# Contract: StudyRepository

**Model**: `models/StudyRepository.js`  
**Purpose**: CRUD operations for study documents (create, read, append, export)

---

## API: create

### Purpose
Create new study document from AI synthesis or user input.

### Signature
```javascript
static async create({ title, content, sourceVideoIds, tags }) -> studyId
```

### Input
```javascript
{
  title: string,               // 1-200 chars
  content: string,             // Markdown text (0-100KB)
  sourceVideoIds: string[],    // At least 1 video ID
  tags: string[]               // Max 10 tags, each 1-30 chars
}
```

### Output
- `studyId`: UUID v4 string

### Preconditions
- `title` is non-empty, max 200 chars
- `content` is valid markdown string
- `sourceVideoIds` contains at least 1 valid youtubeId
- `tags` has max 10 items

### Postconditions
- Study saved in database with `studyId` as key
- `version` initialized to 1
- `changeHistory` has 1 entry (operation: 'create')
- `createdDate` and `lastModified` set to current timestamp

### Error Conditions
- **InvalidTitle**: Title empty or > 200 chars → throw Error
- **InvalidVideoIds**: No source videos or invalid IDs → throw Error
- **TooManyTags**: More than 10 tags → throw Error

---

## API: append

### Purpose
Append content to existing study (preserving version history).

### Signature
```javascript
static async append(studyId, additionalContent, newVideoIds = []) -> updatedStudy
```

### Input
```javascript
{
  studyId: string,             // UUID v4
  additionalContent: string,   // Markdown to append
  newVideoIds: string[]        // Optional: new videos referenced
}
```

### Output
```javascript
{
  studyId: string,
  title: string,
  content: string,             // Original + '\n\n' + additionalContent
  sourceVideoIds: string[],    // Merged (no duplicates)
  version: number,             // Incremented
  changeHistory: [...]         // New entry appended
}
```

### Preconditions
- `studyId` references existing study
- `additionalContent` is non-empty string

### Postconditions
- `content` has additionalContent appended with double newline separator
- `sourceVideoIds` includes new IDs (deduplicated)
- `version` incremented by 1
- `lastModified` updated to current timestamp
- `changeHistory` has new entry with operation: 'append'

### Error Conditions
- **StudyNotFound**: studyId doesn't exist → throw Error
- **EmptyContent**: additionalContent is empty → throw Error

---

## API: getAll

### Purpose
Retrieve all studies ordered by last modified date (for Studies tab).

### Signature
```javascript
static async getAll() -> Study[]
```

### Output
```javascript
[
  {
    studyId: string,
    title: string,
    content: string,
    sourceVideoIds: string[],
    tags: string[],
    createdDate: number,
    lastModified: number,
    version: number,
    changeHistory: [...]
  }
]
```

### Preconditions
- Database is accessible

### Postconditions
- Results sorted by `lastModified` descending (newest first)
- Empty array if no studies exist

---

## API: export

### Purpose
Export study as downloadable markdown file.

### Signature
```javascript
static async export(studyId) -> void
```

### Side Effects
- Triggers browser download of `.md` file
- Filename: `{study-title-slugified}.md`
- Content: Formatted markdown with header (sources, dates, version)

### Preconditions
- `studyId` references existing study
- Browser supports Blob API and download trigger

### Postconditions
- File download initiated
- Markdown format includes:
  - Title as H1
  - Metadata (created, modified, version)
  - Sources list with YouTube URLs
  - Original content

### Error Conditions
- **StudyNotFound**: studyId doesn't exist → throw Error

---

## Contract Tests

### Test 1: Create study with valid data
```javascript
// Arrange
await saveTestVideo({ youtubeId: 'abc' });
await saveTestVideo({ youtubeId: 'def' });

// Act
const studyId = await StudyRepository.create({
  title: 'Power Dynamics Synthesis',
  content: '# Analysis\n\nPower flows through...',
  sourceVideoIds: ['abc', 'def'],
  tags: ['philosophy', 'power']
});

// Assert
expect(studyId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

const study = await StudyRepository.get(studyId);
expect(study.title).toBe('Power Dynamics Synthesis');
expect(study.version).toBe(1);
expect(study.changeHistory.length).toBe(1);
expect(study.changeHistory[0].operation).toBe('create');
```

### Test 2: Append content to study
```javascript
// Arrange
const studyId = await StudyRepository.create({
  title: 'Test Study',
  content: 'Original content',
  sourceVideoIds: ['abc'],
  tags: []
});

// Act
const updated = await StudyRepository.append(
  studyId,
  'Additional section',
  ['def']
);

// Assert
expect(updated.content).toBe('Original content\n\nAdditional section');
expect(updated.version).toBe(2);
expect(updated.sourceVideoIds).toEqual(['abc', 'def']);
expect(updated.changeHistory.length).toBe(2);
expect(updated.changeHistory[1].operation).toBe('append');
expect(updated.changeHistory[1].videosAdded).toEqual(['def']);
```

### Test 3: Get all studies sorted by last modified
```javascript
// Arrange
const id1 = await StudyRepository.create({ title: 'Study 1', content: 'A', sourceVideoIds: ['abc'], tags: [] });
await wait(10);
const id2 = await StudyRepository.create({ title: 'Study 2', content: 'B', sourceVideoIds: ['def'], tags: [] });

// Act
const all = await StudyRepository.getAll();

// Assert
expect(all.length).toBe(2);
expect(all[0].studyId).toBe(id2);  // Most recent first
expect(all[1].studyId).toBe(id1);
```

### Test 4: Export study as markdown
```javascript
// Arrange
const studyId = await StudyRepository.create({
  title: 'Test Export',
  content: '# Main\n\nContent here',
  sourceVideoIds: ['abc123'],
  tags: ['test']
});

// Spy on download
const downloadSpy = jest.spyOn(document, 'createElement');

// Act
await StudyRepository.export(studyId);

// Assert
expect(downloadSpy).toHaveBeenCalledWith('a');
const link = downloadSpy.mock.results[0].value;
expect(link.download).toBe('Test-Export.md');
expect(link.href).toContain('blob:');
```

### Test 5: Error on invalid title
```javascript
// Act & Assert
await expect(
  StudyRepository.create({
    title: '',  // Empty
    content: 'Content',
    sourceVideoIds: ['abc'],
    tags: []
  })
).rejects.toThrow('Invalid title');

await expect(
  StudyRepository.create({
    title: 'x'.repeat(201),  // Too long
    content: 'Content',
    sourceVideoIds: ['abc'],
    tags: []
  })
).rejects.toThrow('Invalid title');
```

### Test 6: Error on missing source videos
```javascript
// Act & Assert
await expect(
  StudyRepository.create({
    title: 'Test',
    content: 'Content',
    sourceVideoIds: [],  // Empty
    tags: []
  })
).rejects.toThrow('Study must reference at least one video');
```

### Test 7: Error on too many tags
```javascript
// Act & Assert
await expect(
  StudyRepository.create({
    title: 'Test',
    content: 'Content',
    sourceVideoIds: ['abc'],
    tags: ['tag1', 'tag2', 'tag3', 'tag4', 'tag5', 'tag6', 'tag7', 'tag8', 'tag9', 'tag10', 'tag11']  // 11 tags
  })
).rejects.toThrow('Too many tags');
```

### Test 8: Append to non-existent study throws error
```javascript
// Act & Assert
await expect(
  StudyRepository.append('non-existent-uuid', 'Content')
).rejects.toThrow('Study not found');
```
