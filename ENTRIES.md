# ADJUSTMENT OF ENTRIES

## SAVING

### SAVING ENTRIES (BASIC)

When saving an entry these should be automatically generated from the video in question using the existing accessable metatdata from the video platform:

- Title
  - retain original title from the video platform
- Author
  - retain original author from the video platform
- Published Date
  - retain original published date from the video platform
- Duration
  - retain original duration from the video platform
- Description
  - retain original description from the video platform
- Analysis
  - generate a summary of the video content using AI analysis of the video content (use description plus notes, guidance and transcription and/or captions for context [depending on availability]). Field that are empty (like notes and guidance since user may not have selected advanced, and transcription and/or captions if not available from platform) are filled with "Not available".
- Category
  - generate a category based on the video platform's categorization and/or analysis of the description and title and tags and AI analysis of the video content. Checks for existing categories and avoid duplicates. Creates new categories as needed.
- Tags
  - generate tags based on the video platform's tags and/or analysis of the description and title and AI analysis of the video content. Checks for existing tags and avoid duplicates. Creates new tags as needed.
- Connections
  - optional, user can select to find connections to other entries based on tags and categories and AI analysis of the video content. This is a more time and resource intensive process that the user may not want to do for every entry, and should be selected by a checkmark if the user wants to do this.
- Video ID
  - unique identifier.
- Thumbnail URL
  - retain original thumbnail from the video platform.

When creating a new entry, all of the above fields should be populated with the relevant information from the video platform.

The user will only have to select (or create) the collection in which to save the entry.

NOTE: The fields Title, Author, Published Date, Duration, Description, Video ID and Thumbnail URL are retained from the video platform and should not be modified or changed in any way.
For the generated fields (Analysis [named Notes in the UI], Category, Tags) we should use the following sequencing:

1. Use the video platform's metadata (description, title, tags, category, and transcript/captions) to generate the initial analysis, category and tags.
2. Use the AI analysis of the video content for generating/selecting the category.
3. Use the AI analysis of the video content and the generated/selected category for generating the tags.


### SAVING ENTRIES (ADVANCED)

When saving an entry, we should also have the option to manually edit the following fields (an advanced feature accesable by selecting advanced) before saving. These are meant to be optional and not required for saving an entry:

- Category
  - manually select or create a category.
- Tags
  - manually select or create tags.
  - We should have a multi-select dropdown for tags that allows for easy selection of existing tags and creation of new tags.
- Notes
  - manually add personal notes.

Also we should have a Guidance field that allows for additional user input to influence the AI analysis of the video content. This field should be optional and not required for saving an entry.

- Guidance
  - to influence the AI analysis and Connections with user input context in order to achieve higher accuracy and alignment with user interest about the video content.

-------
!IMPORTANT:

- The AI insights (summary, categories, tags) should be connected to the entries but stored separately in order to allow for future updates and changes without affecting the original video metadata. This means that they should be generated and stored in a separate table or collection that is linked to the entry by the video ID or a unique identifier. But also when deleting an entry, the associated AI insights should also be deleted to maintain data integrity and avoid orphaned records.
- clear cache in the setting should remove all AI insights and generated content to allow for re-generation if needed.
- we dont need to select the "Ai analysis type", like summary and Smart tags as these should be done automatically in the background as part of the saving process. We only need to select a checkmark for "find connections" as this is a more time and resource intensive process that the user may not want to do for every entry.

-------

### PREVIEWING ENTRIES

Before finalizing the saving of an entry, we should have a preview of the entry showing all the fields including the missing description, category, tags, duration, description. video ID.(need consider proper ordering and layout for this view).
The preview should also have an option to manually edit the description, category (We should have a multi-select dropdown for tags that allows for easy selection of existing categories and creation of new ones) and tags fields (We should have a multi-select dropdown for tags that allows for easy selection of existing tags and creation of new tags), by adding them, removing them or modifying them.

Also in this preview we should have a way to add comments to further influence:

- the AI analysis of the video content and modify it accordingly
  (the context passed should include user input, transcript, and original analysis to modify it).

This is meant a natural language way to provide feedback and insights. This field should be optional and not required for saving an entry.

In this preview we should also have a way to go back to the previous step to make changes if needed (preserving the original form that was compiled by the user).

We should have a way to confirm and save the entry or cancel the saving process if needed.

### NOTES AND CONSIDERATIONS on SAVING ENTRIES

- We should have proper validation for all fields to ensure data integrity.
- We should have a preview of the entry before saving to ensure all information is correct.
- We should have a loading indicator while the entry is being saved.
- We should have proper error handling for any issues that may arise during the saving process.
- We should have a way to cancel the saving process if needed, both during the initial saving and during the preview.
- We should have a way to reset the form to its original state if needed.
- We should have a way to deal with duplicate entries if the video ID already exists in the system. (not allow for duplicates)

### VIEWING ENTRIES

When viewing entries, we will have two views:

- In the Library view we will have a preview of the entries showing the thumbnail, title, author, published date, tags and category.(need consider proper ordering and layout for this view)
- In the single element extended view we will show all the fields including the missing description, category, tags, duration, description. video ID.(need consider proper ordering and layout for this view)
- In the single element extended view we will also have an option to edit the description, category and tags fields.

### AI INSIGHTS and GENERATED CONTENT ARCHITECTURAL CONSIDERATIONS

#### MODELS CHOICES AND SEQUENCING

Right now we have a single call to generate all the AI insights (summary, categories, tags) and store them.
Since we have access to multiple LLMs and models, we should consider breaking this into multiple calls to different models for each insight.
This will allow us to use the best model for each insight and also allow for future updates and changes without affecting the other insights.
For example, we can use a model that is better or more efficient at summarization for the summary and a model that is better or more efficient at classification for the categories and tags. We also have access to embedding models that can be used for generating tags and categories based on similarity and clustering. We also have access to models that have thinking and reasoning capabilities that can be used for generating more accurate and relevant tags and categories based on the video content and context, or for more complex tasks like finding connections. Here is a list of possible candidate models based on availability:

- EMBENDDING MODELS:
embeddinggemma:latest                                    85462619ee72    621 MB    8 days ago
nomic-embed-text:latest                                  0a109f422b47    274 MB    6 months ago

- SUMMARY FINE TUNED MODELS:
summary:latest                                           c896826aa0b7    2.6 GB    6 months ago

- THINKING ONLY MODELS (but newer release compared to the 4B version in "all other models"):
hf.co/bartowski/Qwen_Qwen3-4B-Thinking-2507-GGUF:Q8_0    e7892eb03d22    4.3 GB    2 months ago

- ALL OTHER MODELS:
gpt-oss:20b                                              05afbac4bad6    13 GB     2 months ago
qwenVL:3B                                                da2e52f6cec5    4.6 GB    5 months ago
qwen3:1B                                                 c49ad4018950    639 MB    5 months ago
qwen3:2B                                                 635c4c2270fe    1.8 GB    5 months ago
qwen3:4B                                                 cbc18a9d915e    4.3 GB    5 months ago
qwen3:8B                                                 df4b7b4e941f    8.7 GB    5 months ago
qwen3:14B                                                1722fa1958ae    12 GB     5 months ago

- UNCENSORED MODELS (maybe as fallback option if other models refuse to process content):
Lexi:latest                                              8f17ebcf99f4    8.5 GB    6 months ago

#### PERFORMANCE CONSIDERATIONS

We may also want to consider using parallel processing to speed up the generation process with consideration to the sequencing mentioned above (context dependencies that are necessary for higher accuracy).

#### EASE OF UPDATING AND MAINTAINING

We should also consider the ease the development and maintenance of the system by having a modular architecture that allows for easy updates and changes to the models and insights without affecting the other parts of the system. This includes having a clear separation of concerns and responsibilities between the different components and layers of the system and having a clear and consistent interface and communication between them.
In addition would be good to have all prompts and configurations stored in a separate configuration file or database that can be easily updated and changed without affecting the codebase.

### UI CONSIDERATIONS

- We should have a clean, simple and uncluttered interface that is easy to navigate.
- We should have a consistent design language across all views and forms.
- We should keep the user experience in mind and make it as intuitive as possible.
- We should have proper spacing and alignment for all elements.
- We should have a way to easily navigate between the different views and forms.
- We should have a way to easily access the advanced features when needed while maintaining a clean and simple interface for basic use.