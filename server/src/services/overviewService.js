import { fetchGitHubFile } from './githubService.js';
import { generateJsonWithGemini } from './geminiService.js';
import {
  buildOverviewPrompt,
  normalizeAndGroundOverview,
  selectImportantCandidatePaths,
} from '../utils/repoContext.js';

const OVERVIEW_SYSTEM_INSTRUCTION =
  'You are CodeSage, a patient senior software engineering mentor helping beginner developers understand an unfamiliar GitHub repository. Stay strictly grounded in the provided files and README; never invent files, dependencies, or features.';

const OVERVIEW_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    techStack: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    architecture: { type: 'STRING' },
    importantFiles: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          path: { type: 'STRING' },
          role: { type: 'STRING' },
          reason: { type: 'STRING' },
        },
        required: ['path', 'role', 'reason'],
      },
    },
  },
  required: ['summary', 'techStack', 'architecture', 'importantFiles'],
};

/**
 * Generates a grounded project overview and list of important entry-point files
 * using real repository metadata, tree structure, README, and key config/entry files.
 */
export async function generateRepoOverview(
  { repo, tree, readme },
  { fetchFile = fetchGitHubFile, generateJson = generateJsonWithGemini } = {}
) {
  const candidatePaths = selectImportantCandidatePaths(tree);

  const fileResults = await Promise.allSettled(
    candidatePaths.map((filePath) =>
      fetchFile(repo.owner, repo.name, filePath, { ref: repo.defaultBranch })
    )
  );

  const keyFiles = [];
  for (const result of fileResults) {
    if (result.status !== 'fulfilled') {
      continue;
    }
    const file = result.value;
    if (file && !file.isBinary && !file.tooLarge && typeof file.content === 'string') {
      keyFiles.push({ path: file.path, content: file.content });
    }
  }

  const prompt = buildOverviewPrompt({ repo, tree, readme, keyFiles });

  const rawOverview = await generateJson({
    systemInstruction: OVERVIEW_SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: OVERVIEW_RESPONSE_SCHEMA,
  });

  const overview = normalizeAndGroundOverview(rawOverview, tree);

  return {
    ...overview,
    analyzedFiles: keyFiles.map((file) => file.path),
  };
}
