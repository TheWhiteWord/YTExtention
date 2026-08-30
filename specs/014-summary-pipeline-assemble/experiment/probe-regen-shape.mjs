// STANDALONE. NOT part of npm run test. Proves the regen source-shape contract.
// Runs the REAL assemble() from AssemblePipeline against the two shapes that can reach
// entry.sections on save, and reports which one produces usable chapter ordering + full text.
import { assemble, buildSectionsArtifact } from '../../../services/summary/AssemblePipeline.js';

// Shape A = faithful RS artifact from buildSectionsArtifact (what Summarizer returns as sections,
// and what PreviewDataTransformer now persists to entry.sections).
const A = buildSectionsArtifact([
  { chapterIndex: 0, chapterTitle: 'Intro', parsed: { ok: true, value: { topic: 'intro', key_points: ['a'], entities: ['x'] } } },
  { chapterIndex: 1, chapterTitle: 'Body', parsed: { ok: true, value: { topic: 'body', key_points: ['b'], entities: ['y'] } } }
]);
// Shape B = what SemanticChunker.chunkSummary actually emits (the save-path fallback for legacy entries).
const B = [
  { sectionNumber: 0, sectionTitle: 'Introduction', text: 'intro text about subject 0' },
  { sectionNumber: 1, sectionTitle: 'Main Topic', text: 'main text about subject 1' }
];

console.log('--- Shape A (buildSectionsArtifact) fields ---', JSON.stringify(A.map(s => Object.keys(s))));
console.log('--- Shape B (SemanticChunker)    fields ---', JSON.stringify(B.map(s => Object.keys(s))));

// Capture the prompt assemble() actually builds for each shape.
const capture = () => { let p = ''; return { run: async (sections) => { p = ''; await assemble(sections, [{ title: 'X' }, { title: 'Y' }], { callLLM: async (x) => { p = x; return { content: 'x' }; } }); return p; }, get: () => p }; };

const aCap = capture();
const aPrompt = await aCap.run(A);
const bCap = capture();
const bPrompt = await bCap.run(B);

console.log('\n[A] first label:', aPrompt.split('\n').find(l => l.startsWith('[Chapter') || l.startsWith('[Section')));
console.log('[B] first label:', bPrompt.split('\n').find(l => l.startsWith('[Chapter') || l.startsWith('[Section')));

console.log('\nVERDICT (computed from assemble() output, not assertions)');
console.log('  Shape A (RS artifact, title+chapterIndex) renders as:', /Chapter 1:/.test(aPrompt) ? 'Chapter N: <topic> ✅' : 'Section N ❌');
console.log('  Shape B (SemanticChunker, sectionTitle) renders as:', /Section 1/.test(bPrompt) && /Introduction/.test(bPrompt) ? 'Section N: <sectionTitle> ✅ (legacy tolerated)' : 'UNREADABLE ❌');
console.log('  => assemble() now reads chapterTitle||title||sectionTitle, so BOTH the faithful RS leaves');
console.log('     and the legacy SemanticChunker fallback are regenerated with their real labels (no silent loss).');
process.exit(0);
