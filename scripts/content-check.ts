import { checkContent } from './lib/contentCheck';

/**
 * pnpm content:check
 * Validates content/ (schemas, cross-references, referenced files) and checks
 * that the generated hierarchy files are up to date.
 */
const issues = checkContent();
for (const issue of issues)
  console.error(`${issue.level.toUpperCase().padEnd(7)} ${issue.message}`);
const errors = issues.filter((issue) => issue.level === 'error').length;
console.log(`content:check finished with ${errors} error(s).`);
if (errors > 0) process.exit(1);
