import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

# Cache configuration (5 minutes)
CACHE_DURATION = 300  # seconds
cache = {
    'data': None,
    'last_updated': 0
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
ATOM_NAMESPACE = {'atom': 'http://www.w3.org/2005/Atom'}

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
    except Exception as e:
        # If fetch fails, return empty list or log the error
        print(f"Error fetching feed: {e}")
        return None

    try:
        root = ET.fromstring(response.content)
    except ET.ParseError as e:
        print(f"Error parsing XML: {e}")
        return None

    parsed_entries = []
    
    # Iterate through all entry elements
    for entry in root.findall('atom:entry', ATOM_NAMESPACE):
        title_el = entry.find('atom:title', ATOM_NAMESPACE)
        date_str = title_el.text if title_el is not None else "Unknown Date"
        
        link_el = entry.find("atom:link[@rel='alternate']", ATOM_NAMESPACE)
        if link_el is None:
            link_el = entry.find("atom:link", ATOM_NAMESPACE)
        base_link = link_el.attrib.get('href', '') if link_el is not None else ''
        
        content_el = entry.find('atom:content', ATOM_NAMESPACE)
        html_content = content_el.text if content_el is not None else ""
        
        # Parse the HTML content using BeautifulSoup to extract individual updates
        soup = BeautifulSoup(html_content, 'html.parser')
        h3_tags = soup.find_all('h3')
        
        if not h3_tags:
            # Fallback if there are no H3 headers (treat whole content as General)
            item_id = f"{date_str.replace(' ', '_').replace(',', '')}_0"
            parsed_entries.append({
                'id': item_id,
                'date': date_str,
                'type': 'General',
                'content': str(soup),
                'link': base_link
            })
        else:
            for idx, h3 in enumerate(h3_tags):
                update_type = h3.get_text().strip()
                
                # Gather siblings until the next H3 tag
                sibling_html = []
                curr = h3.next_sibling
                while curr and getattr(curr, 'name', None) != 'h3':
                    # Check if it is a Tag or NavigableString
                    if getattr(curr, 'name', None) is not None:
                        sibling_html.append(str(curr))
                    elif isinstance(curr, str) and curr.strip():
                        sibling_html.append(curr)
                    curr = curr.next_sibling
                
                content_body = "".join(sibling_html).strip()
                # Create a unique ID for referencing/bookmarking
                item_id = f"{date_str.replace(' ', '_').replace(',', '')}_{idx}"
                
                # Generate a link specific to this section if available
                section_link = base_link
                if '#' not in section_link and idx == 0:
                    # Keep the original anchor link if it's the first element
                    pass
                
                parsed_entries.append({
                    'id': item_id,
                    'date': date_str,
                    'type': update_type,
                    'content': content_body,
                    'link': section_link
                })
                
    return parsed_entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('force', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or cache['data'] is None or (current_time - cache['last_updated'] > CACHE_DURATION):
        data = fetch_and_parse_feed()
        if data is not None:
            cache['data'] = data
            cache['last_updated'] = current_time
        elif cache['data'] is None:
            # If fetch failed and we have no cache, return empty list with error code
            return jsonify({'error': 'Failed to fetch release notes feed', 'notes': []}), 502
            
    return jsonify({
        'last_updated': cache['last_updated'],
        'notes': cache['data']
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
