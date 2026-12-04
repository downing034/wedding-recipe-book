import { type Recipe } from '../types';

export interface FilterState {
  type: string[];
  cuisine: string[];
  difficulty: string[];
  cookMethod: string[];
  dietary: string[];
}

export interface ListQuery {
  searchQuery: string;
  category: string | null;
  filters: FilterState;
}

export const FILTER_KEYS = ['type', 'cuisine', 'difficulty', 'cookMethod', 'dietary'] as const;

export const emptyFilters = (): FilterState => ({
  type: [],
  cuisine: [],
  difficulty: [],
  cookMethod: [],
  dietary: []
});

// Filter recipes based on search, category, and filters
export const filterRecipes = (
  recipes: Recipe[],
  { searchQuery, category, filters }: ListQuery
): Recipe[] => {
  let filtered = recipes;

  // Category filter
  if (category) {
    filtered = filtered.filter(recipe => recipe.type === category);
  }

  // Search filter
  if (searchQuery.trim()) {
    const query = searchQuery.toLowerCase();

    // Special handling for "quick" - filter by total time <= 30 minutes
    if (query === 'quick') {
      filtered = filtered.filter(recipe => {
        const totalTime = (recipe.prepTime || 0) + (recipe.cookTime || 0);
        return totalTime <= 30;
      });
    } else {
      // Regular text search
      filtered = filtered.filter(recipe =>
        recipe.name.toLowerCase().includes(query) ||
        (recipe.description && recipe.description.toLowerCase().includes(query)) ||
        (recipe.attribution && recipe.attribution.toLowerCase().includes(query)) ||
        recipe.cuisine.toLowerCase().includes(query) ||
        recipe.tags.some(tag => tag.toLowerCase().includes(query)) ||
        recipe.ingredients.some(ing => ing.item.toLowerCase().includes(query))
      );
    }
  }

  // Additional filters
  if (filters.type.length > 0) {
    filtered = filtered.filter(recipe => filters.type.includes(recipe.type));
  }

  if (filters.cuisine.length > 0) {
    filtered = filtered.filter(recipe => filters.cuisine.includes(recipe.cuisine));
  }

  if (filters.difficulty.length > 0) {
    filtered = filtered.filter(recipe => filters.difficulty.includes(recipe.difficulty));
  }

  if (filters.cookMethod.length > 0) {
    filtered = filtered.filter(recipe =>
      recipe.cookMethod.some(method => filters.cookMethod.includes(method))
    );
  }

  if (filters.dietary.length > 0) {
    filtered = filtered.filter(recipe => {
      return filters.dietary.every(diet => {
        switch (diet) {
          case 'vegetarian': return recipe.isVegetarian;
          case 'vegan': return recipe.isVegan;
          case 'gluten-free': return recipe.isGlutenFree;
          default: return true;
        }
      });
    });
  }

  return filtered;
};

export const toggleFilterValue = (
  filters: FilterState,
  key: keyof FilterState,
  value: string
): FilterState => ({
  ...filters,
  [key]: filters[key].includes(value)
    ? filters[key].filter(item => item !== value)
    : [...filters[key], value]
});

export const countActiveFilters = (filters: FilterState): number =>
  Object.values(filters).flat().length;

// URL <-> list state. Example: /recipes?category=soup&q=chili&cuisine=Italian&cuisine=Mexican
export const parseListParams = (params: URLSearchParams): ListQuery => {
  const filters = emptyFilters();
  for (const key of FILTER_KEYS) {
    filters[key] = [...new Set(params.getAll(key).filter(Boolean))];
  }
  return {
    searchQuery: params.get('q') ?? '',
    category: params.get('category') || null,
    filters
  };
};

export const buildListParams = ({ searchQuery, category, filters }: ListQuery): URLSearchParams => {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (searchQuery.trim()) params.set('q', searchQuery.trim());
  for (const key of FILTER_KEYS) {
    for (const value of filters[key]) params.append(key, value);
  }
  return params;
};
