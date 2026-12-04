import { describe, expect, it } from 'vitest';
import { type Recipe } from '../types';
import {
  buildListParams,
  countActiveFilters,
  emptyFilters,
  filterRecipes,
  parseListParams,
  toggleFilterValue,
  type ListQuery
} from './recipeFilters';

const make = (overrides: Partial<Recipe> & { id: string }): Recipe => ({
  name: overrides.id,
  type: 'entree',
  cuisine: 'American',
  isFavorite: false,
  isVegetarian: false,
  isVegan: false,
  isGlutenFree: false,
  cookMethod: ['oven'],
  prepTime: 20,
  cookTime: 40,
  totalTime: 60,
  difficulty: 'medium',
  servings: 4,
  ingredients: [{ amount: 1, unit: 'cup', item: 'flour' }],
  instructions: ['Cook it'],
  tags: [],
  createdAt: '2025-01-01T00:00:00Z',
  ...overrides
});

const chili = make({
  id: 'chili',
  name: 'Family Chili',
  type: 'soup',
  cookMethod: ['stovetop', 'slow cooker'],
  attribution: 'Ron and Michelle',
  tags: ['comfort food'],
  ingredients: [{ amount: 1, unit: 'lb', item: 'ground chuck' }]
});
const pasta = make({
  id: 'pasta',
  name: 'Weeknight Pasta',
  cuisine: 'Italian',
  description: 'Fast tomato basil dinner',
  isVegetarian: true,
  prepTime: 10,
  cookTime: 20,
  difficulty: 'easy',
  cookMethod: ['stovetop']
});
const salad = make({
  id: 'salad',
  name: 'Garden Salad',
  type: 'salad',
  isVegetarian: true,
  isVegan: true,
  isGlutenFree: true,
  prepTime: 10,
  cookTime: 0,
  difficulty: 'easy',
  cookMethod: ['no-cook']
});
const brisket = make({
  id: 'brisket',
  name: 'Smoked Brisket',
  cuisine: 'BBQ',
  isGlutenFree: true,
  prepTime: 30,
  cookTime: 600,
  difficulty: 'hard',
  cookMethod: ['smoker']
});
const all = [chili, pasta, salad, brisket];

const query = (overrides: Partial<ListQuery> = {}): ListQuery => ({
  searchQuery: '',
  category: null,
  filters: emptyFilters(),
  ...overrides
});

const ids = (recipes: Recipe[]) => recipes.map(r => r.id);

describe('filterRecipes', () => {
  it('returns everything when nothing is selected', () => {
    expect(ids(filterRecipes(all, query()))).toEqual(['chili', 'pasta', 'salad', 'brisket']);
  });

  it('filters by category (recipe type)', () => {
    expect(ids(filterRecipes(all, query({ category: 'soup' })))).toEqual(['chili']);
  });

  it('searches name, description, attribution, cuisine, tags and ingredients, ignoring case', () => {
    expect(ids(filterRecipes(all, query({ searchQuery: 'WEEKNIGHT' })))).toEqual(['pasta']);
    expect(ids(filterRecipes(all, query({ searchQuery: 'basil' })))).toEqual(['pasta']);
    expect(ids(filterRecipes(all, query({ searchQuery: 'michelle' })))).toEqual(['chili']);
    expect(ids(filterRecipes(all, query({ searchQuery: 'bbq' })))).toEqual(['brisket']);
    expect(ids(filterRecipes(all, query({ searchQuery: 'comfort' })))).toEqual(['chili']);
    expect(ids(filterRecipes(all, query({ searchQuery: 'ground chuck' })))).toEqual(['chili']);
  });

  it('treats a blank search as no search', () => {
    expect(filterRecipes(all, query({ searchQuery: '   ' }))).toHaveLength(4);
  });

  it('treats the search "quick" as prep + cook time of 30 minutes or less', () => {
    expect(ids(filterRecipes(all, query({ searchQuery: 'quick' })))).toEqual(['pasta', 'salad']);
    expect(ids(filterRecipes(all, query({ searchQuery: 'Quick' })))).toEqual(['pasta', 'salad']);
  });

  it('matches any selected value within one filter group', () => {
    const filters = { ...emptyFilters(), cuisine: ['Italian', 'BBQ'] };
    expect(ids(filterRecipes(all, query({ filters })))).toEqual(['pasta', 'brisket']);
  });

  it('matches a recipe when any of its cook methods is selected', () => {
    const filters = { ...emptyFilters(), cookMethod: ['slow cooker'] };
    expect(ids(filterRecipes(all, query({ filters })))).toEqual(['chili']);
  });

  it('filters by type and difficulty', () => {
    expect(ids(filterRecipes(all, query({ filters: { ...emptyFilters(), type: ['salad', 'soup'] } }))))
      .toEqual(['chili', 'salad']);
    expect(ids(filterRecipes(all, query({ filters: { ...emptyFilters(), difficulty: ['easy'] } }))))
      .toEqual(['pasta', 'salad']);
  });

  it('requires every selected dietary preference', () => {
    expect(ids(filterRecipes(all, query({ filters: { ...emptyFilters(), dietary: ['vegetarian'] } }))))
      .toEqual(['pasta', 'salad']);
    expect(ids(filterRecipes(all, query({ filters: { ...emptyFilters(), dietary: ['vegetarian', 'gluten-free'] } }))))
      .toEqual(['salad']);
    expect(ids(filterRecipes(all, query({ filters: { ...emptyFilters(), dietary: ['vegan'] } }))))
      .toEqual(['salad']);
  });

  it('combines category, search and filter groups (all must match)', () => {
    const filters = { ...emptyFilters(), difficulty: ['easy'], dietary: ['vegetarian'] };
    expect(ids(filterRecipes(all, query({ filters })))).toEqual(['pasta', 'salad']);
    expect(ids(filterRecipes(all, query({ filters, category: 'salad' })))).toEqual(['salad']);
    expect(ids(filterRecipes(all, query({ filters, searchQuery: 'pasta' })))).toEqual(['pasta']);
    expect(filterRecipes(all, query({ filters, category: 'soup' }))).toEqual([]);
  });
});

describe('toggleFilterValue and countActiveFilters', () => {
  it('adds a value that is off and removes one that is on', () => {
    const on = toggleFilterValue(emptyFilters(), 'cuisine', 'Italian');
    expect(on.cuisine).toEqual(['Italian']);
    expect(countActiveFilters(on)).toBe(1);
    const off = toggleFilterValue(on, 'cuisine', 'Italian');
    expect(off).toEqual(emptyFilters());
    expect(countActiveFilters(off)).toBe(0);
  });
});

describe('list state in the URL', () => {
  it('reads an empty URL as no search, no category, no filters', () => {
    expect(parseListParams(new URLSearchParams(''))).toEqual(query());
  });

  it('round-trips search, category and every filter group', () => {
    const state = query({
      searchQuery: 'slow cooker',
      category: 'soup',
      filters: {
        type: ['soup', 'entree'],
        cuisine: ['Italian', 'Tex-Mex'],
        difficulty: ['easy'],
        cookMethod: ['slow cooker', 'no-cook'],
        dietary: ['gluten-free']
      }
    });
    const url = buildListParams(state).toString();
    expect(parseListParams(new URLSearchParams(url))).toEqual(state);
  });

  it('leaves empty values out of the URL', () => {
    expect(buildListParams(query()).toString()).toBe('');
    expect(buildListParams(query({ category: 'soup' })).toString()).toBe('category=soup');
  });

  it('ignores blank and repeated filter values', () => {
    const parsed = parseListParams(new URLSearchParams('cuisine=Italian&cuisine=Italian&cuisine='));
    expect(parsed.filters.cuisine).toEqual(['Italian']);
  });
});
