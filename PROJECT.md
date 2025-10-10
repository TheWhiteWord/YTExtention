We must build a WORKING CHROME EXTENSION
=========================================
- youtube video based
- micro development (focus on detailed youtube sorting first)
- saving, analyzing, expanding on yourube videos and save them to collections
- automatic tracking of watched videos, relationships, tags, etc.
- standard saves (preview) or recursive cowork with Ai to build the best entries
- ollama based api for local ai processing (different models for different tasks)
- live search and filtering
- local storage (indexeddb) with sync to google drive or dropbox
- live preview of app as we build it
- modular design for future expansion (other video sites, other content types, etc.)

App must be built to work not as a prototype or mockup.
We must build a WORKING CHROME EXTENSION
=========================================   

DESIGN NOTES:
- simple, clean, intuitive UI/UX
- responsive design for various screen sizes
- easy navigation and access to features
- focus on usability and user experience
- modular and scalable architecture
- efficient data storage and retrieval

USER EXPERIENCE:
- As user lands on a supported url (right now youtube only ) the app allows to save the video to a collection.
- Using the metadata of the video (title, description, tags, transcript, comments etc.) the app generatesset of relevant data to be saved using the Ollama API.
This includes:
  - summary of the video
  - key points and takeaways
  - related videos and topics
  - questions and answers (allow for notes and comments by user to create a more personalized entry and give more context for features like tags and categories)
  - tags and categories
- simple icon based interface for saving and managing videos( giving the feeling of a collection of items
- expansion of the saved video entry to show more details and related content
- live search and filtering of saved videos and collections)
Considerations:
- consider micro adjustment to the UI/UX based on actual YT user experience, data access and out of the box considerations (like use of comments summaries and analisys for context inject or further details questions and answers, or screenshots of video content for visual reference to be analised by image llm models, maybe ven ocr llm capabilities for text in video frames)
RESEARCH to do:
- Latest Ollama API documentation and examples
- Chrome Extension development best practices
- System local chrome version and compatibility
- IndexedDB usage and optimization
- Google Drive and Dropbox API for sync functionality
- YouTube Data API for video metadata retrieval
-possible good Ollam avaiable models for different tasks