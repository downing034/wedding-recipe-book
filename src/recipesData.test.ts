import { describe, expect, it } from 'vitest';
import { recipes } from './recipesData';
import { type Recipe } from './types';

type Entry = Pick<Recipe, 'id' | 'name' | 'createdAt'>;

// The recipe id is the recipe's public address: /recipes/<id>.
// Returns one readable message per id that is used by more than one recipe.
export const findDuplicateIdProblems = (list: Entry[]): string[] => {
  const byId = new Map<string, { recipe: Entry; position: number }[]>();
  list.forEach((recipe, index) => {
    const key = recipe.id.toLowerCase();
    byId.set(key, [...(byId.get(key) ?? []), { recipe, position: index + 1 }]);
  });

  const problems: string[] = [];
  for (const [id, uses] of byId) {
    if (uses.length < 2) continue;
    // The original is the oldest recipe; when dates tie, the one listed first in the file
    const ordered = [...uses].sort(
      (a, b) => a.recipe.createdAt.localeCompare(b.recipe.createdAt) || a.position - b.position
    );
    const [original, ...newer] = ordered;
    const describeUse = (use: (typeof uses)[number]) =>
      `"${use.recipe.name}" (recipe #${use.position} in recipesData.ts, created ${use.recipe.createdAt.slice(0, 10)})`;
    problems.push(
      [
        `Duplicate recipe id "${id}" is shared by ${uses.length} recipes:`,
        `  ORIGINAL: ${describeUse(original)}`,
        ...newer.map(use => `  NEW:      ${describeUse(use)}`),
        `Fix: give the NEW recipe a different id.`,
        `Do not change the ORIGINAL recipe's id: it is the live address /recipes/${id},`,
        `and changing it breaks that page's existing links and bookmarks.`,
        `Only rename the original if you mean to break those old links.`
      ].join('\n')
    );
  }
  return problems;
};

describe('recipe ids', () => {
  it('are unique', () => {
    const problems = findDuplicateIdProblems(recipes);
    if (problems.length > 0) {
      throw new Error(`\n\n${problems.join('\n\n')}\n`);
    }
  });

  it('are URL-safe: lowercase letters, numbers and single dashes only', () => {
    const bad = recipes
      .filter(recipe => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(recipe.id))
      .map(recipe => `"${recipe.id}" (${recipe.name})`);
    expect(bad, 'These ids would not work as a /recipes/<id> address').toEqual([]);
  });
});

describe('the duplicate id message', () => {
  it('names the id, both recipe titles, and which one to rename', () => {
    const [message] = findDuplicateIdProblems([
      { id: 'chili', name: 'Grandma Chili', createdAt: '2025-10-09T00:00:00Z' },
      { id: 'pasta', name: 'Pasta', createdAt: '2025-10-09T00:00:00Z' },
      { id: 'chili', name: 'Ron and Michelle\'s Chili', createdAt: '2026-12-04T00:00:00Z' }
    ]);
    expect(message).toContain('Duplicate recipe id "chili"');
    expect(message).toContain('ORIGINAL: "Grandma Chili" (recipe #1');
    expect(message).toContain('NEW:      "Ron and Michelle\'s Chili" (recipe #3');
    expect(message).toContain('give the NEW recipe a different id');
    expect(message).toContain('breaks that page\'s existing links and bookmarks');
  });

  it('reports nothing when every id is different', () => {
    expect(findDuplicateIdProblems([
      { id: 'a', name: 'A', createdAt: '2025-01-01T00:00:00Z' },
      { id: 'b', name: 'B', createdAt: '2025-01-01T00:00:00Z' }
    ])).toEqual([]);
  });
});
