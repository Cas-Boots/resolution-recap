import { execFileSync } from 'node:child_process';
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** The instructions for Claude are only useful while they are true, and nobody notices when they stop being so. */
const read = (file: string) => readFileSync(file, 'utf8');
const rules = globSync('.claude/rules/*.md');
const skills = globSync('.claude/skills/*/SKILL.md');
const agents = globSync('.claude/agents/*.md');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f));
const names = new Set(files.map((f) => path.basename(f)));
const code = files.filter((f) => /^(src|scripts|\.claude\/skills)\/.*\.(ts|svelte|mjs|js|py|html)$/.test(f) && f !== 'src/instructions.test.ts').map(read).join('\n');

const frontmatter = (file: string) => /^---\n([\s\S]*?)\n---\n/.exec(read(file))?.[1] ?? '';
const field = (file: string, name: string) => new RegExp(`^${name}: (.+)$`, 'm').exec(frontmatter(file))?.[1];

/** Files and functions that are named between backticks, and are not there */
function missing(file: string): string[] {
	const text = read(file).replace(/^---\n[\s\S]*?\n---\n/, '').replace(/```[\s\S]*?```/g, '');
	return [...text.matchAll(/`([^`\n]+)`/g)].map(([, name]) => name).filter((name) => {
		const fn = /^([A-Za-z]\w+)\(.*\)$/.exec(name)?.[1];
		if (fn) return !new RegExp(`\\b${fn}\\b`).test(code);
		if (!/^[\w@.+/-]+\.(ts|js|mjs|svelte|py|md|json|css|html|png|yml|sh)$/.test(name) && !/^(src|scripts|static|\.claude|\.github)\/[\w./-]+$/.test(name)) return false;
		return name.includes('/') ? !existsSync(name) && !files.some((f) => f.endsWith(`/${name}`)) : !names.has(name);
	});
}

describe('the instructions for Claude', () => {
	it.each(['CLAUDE.md', ...rules, ...skills, ...agents])('%s only names what exists', (file) => {
		expect(missing(file)).toEqual([]);
	});

	it('are short where every session reads them', () => {
		expect(read('CLAUDE.md').split('\n').length).toBeLessThan(120);
	});

	it.each(rules)('%s loads with the files it is about', (file) => {
		const paths = [...frontmatter(file).matchAll(/^ {2}- "(.+)"$/gm)].map(([, glob]) => glob);
		expect(paths.length).toBeGreaterThan(0);
		expect(paths.filter((glob) => globSync(glob).length === 0)).toEqual([]);
	});

	it('name every rule in the table', () => {
		const table = read('CLAUDE.md').split('## Where the rest is')[1];
		expect(rules.map((f) => path.basename(f)).filter((name) => !table.includes(`\`${name}\``))).toEqual([]);
	});

	it.each(skills)('%s can be found', (file) => {
		expect(field(file, 'name')).toBe(path.basename(path.dirname(file)));
		// The limit of the Agent Skills standard
		expect(field(file, 'description')?.length).toBeLessThanOrEqual(1024);
	});

	it.each(agents)('%s says which model it needs', (file) => {
		expect(field(file, 'name')).toBe(path.basename(file, '.md'));
		// Names without a version always mean the newest one
		expect(field(file, 'model')).toMatch(/^(haiku|sonnet|opus|inherit)$/);
	});
});
