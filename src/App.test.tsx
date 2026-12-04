import { describe, expect, it } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router';
import App from './App';
import { recipes } from './recipesData';
import { emptyFilters, filterRecipes } from './lib/recipeFilters';

let currentUrl = '';
let navigate: NavigateFunction;

const Probe = () => {
  const location = useLocation();
  navigate = useNavigate();
  currentUrl = location.pathname + location.search;
  return null;
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <App />
      <Probe />
    </MemoryRouter>
  );

const goBack = () => act(() => { navigate(-1); });
const goForward = () => act(() => { navigate(1); });

const pageTitle = () => screen.getAllByRole('heading', { level: 1 })[0].textContent;
const countShown = () => {
  const text = screen.getByText(/recipes? found$/).textContent ?? '';
  return Number(text.split(' ')[0]);
};
const expected = (query: Partial<Parameters<typeof filterRecipes>[1]>) =>
  filterRecipes(recipes, { searchQuery: '', category: null, filters: emptyFilters(), ...query }).length;
const modalFor = (name: string) => screen.queryByRole('heading', { level: 1, name });

const chili = recipes.find(r => r.id === 'ron-and-michelles-chili')!;

const wait = (ms: number) => act(() => new Promise<void>(resolve => { setTimeout(resolve, ms); }));

// Home -> Soups -> open the chili: two pages of history sit under the recipe
const openChiliFromSoups = async (user: ReturnType<typeof userEvent.setup>) => {
  renderAt('/');
  await user.click(screen.getAllByText('SOUPS')[0]);
  await user.click(screen.getByRole('heading', { level: 3, name: chili.name }));
  expect(currentUrl).toBe(`/recipes/${chili.id}`);
};

describe('pages and their URLs', () => {
  it('shows home at /', () => {
    renderAt('/');
    expect(pageTitle()).toContain('Recipe Collection');
  });

  it('shows every recipe at /recipes', () => {
    renderAt('/recipes');
    expect(pageTitle()).toBe('All Recipes');
    expect(countShown()).toBe(recipes.length);
  });

  it('sends an unknown address back to home', () => {
    renderAt('/nope');
    expect(currentUrl).toBe('/');
    expect(pageTitle()).toContain('Recipe Collection');
  });

  it('goes from a home category tile to that category, and back returns home', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getAllByText('SOUPS')[0]);
    expect(currentUrl).toBe('/recipes?category=soup');
    expect(pageTitle()).toBe('Soup Recipes');
    expect(countShown()).toBe(expected({ category: 'soup' }));

    goBack();
    expect(currentUrl).toBe('/');
    expect(pageTitle()).toContain('Recipe Collection');
  });

  it('goes from the home search box to a search URL', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.type(screen.getByPlaceholderText('Search all recipes...'), 'chili{Enter}');
    expect(currentUrl).toBe('/recipes?q=chili');
    expect(pageTitle()).toBe('Search Results for "chili"');
    expect(countShown()).toBe(expected({ searchQuery: 'chili' }));
  });

  it('returns home from the list arrow', async () => {
    const user = userEvent.setup();
    renderAt('/recipes?category=soup');
    await user.click(screen.getByRole('button', { name: 'Back to home' }));
    expect(currentUrl).toBe('/');
  });
});

describe('recipe URLs', () => {
  it('opens a recipe from the list at /recipes/<id>, and back returns to the same list', async () => {
    const user = userEvent.setup();
    renderAt('/recipes?category=soup&difficulty=easy');
    const before = countShown();

    await user.click(screen.getByRole('heading', { level: 3, name: chili.name }));
    expect(currentUrl).toBe(`/recipes/${chili.id}`);
    expect(modalFor(chili.name)).toBeInTheDocument();
    // The list stays underneath, unchanged
    expect(countShown()).toBe(before);

    goBack();
    expect(currentUrl).toBe('/recipes?category=soup&difficulty=easy');
    expect(modalFor(chili.name)).not.toBeInTheDocument();
    expect(countShown()).toBe(before);

    goForward();
    expect(currentUrl).toBe(`/recipes/${chili.id}`);
    expect(modalFor(chili.name)).toBeInTheDocument();
  });

  it('closing a recipe with Escape returns to the page it was opened from', async () => {
    const user = userEvent.setup();
    renderAt('/recipes?q=chili');
    await user.click(screen.getByRole('heading', { level: 3, name: chili.name }));
    expect(modalFor(chili.name)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(currentUrl).toBe('/recipes?q=chili');
    expect(modalFor(chili.name)).not.toBeInTheDocument();
  });

  it('two Escape presses at the same instant only go back once', async () => {
    const user = userEvent.setup();
    await openChiliFromSoups(user);
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(currentUrl).toBe('/recipes?category=soup');
  });

  it('the close button returns to the page underneath after its animation', async () => {
    const user = userEvent.setup();
    await openChiliFromSoups(user);
    const close = screen.getByRole('button', { name: 'Close recipe' });
    await user.click(close);
    await user.click(close);
    expect(currentUrl).toBe(`/recipes/${chili.id}`);

    await waitFor(() => expect(currentUrl).toBe('/recipes?category=soup'));
    await wait(400);
    expect(currentUrl).toBe('/recipes?category=soup');
    expect(modalFor(chili.name)).not.toBeInTheDocument();
  });

  it('clicking outside the recipe closes it the same way', async () => {
    const user = userEvent.setup();
    await openChiliFromSoups(user);
    await user.click(screen.getByTestId('recipe-backdrop'));
    await waitFor(() => expect(currentUrl).toBe('/recipes?category=soup'));
  });

  it('pressing back while the recipe is still closing only goes back once', async () => {
    const user = userEvent.setup();
    await openChiliFromSoups(user);
    await user.click(screen.getByRole('button', { name: 'Close recipe' }));
    goBack();
    expect(currentUrl).toBe('/recipes?category=soup');

    await wait(400);
    expect(currentUrl).toBe('/recipes?category=soup');
  });

  it('going forward to a recipe shows the list as it is now, not as it was', async () => {
    const user = userEvent.setup();
    await openChiliFromSoups(user);
    goBack();
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    await user.click(screen.getByRole('button', { name: 'Difficulty' }));
    await user.click(screen.getByRole('button', { name: 'Hard' }));
    const filtered = countShown();
    expect(filtered).toBe(expected({ category: 'soup', filters: { ...emptyFilters(), difficulty: ['hard'] } }));

    goForward();
    expect(modalFor(chili.name)).toBeInTheDocument();
    expect(countShown()).toBe(filtered);

    await user.keyboard('{Escape}');
    expect(currentUrl).toBe('/recipes?category=soup&difficulty=hard');
    expect(countShown()).toBe(filtered);
  });

  it('opens a recipe from a direct link over the full list, and closing lands on /recipes', async () => {
    const user = userEvent.setup();
    renderAt(`/recipes/${chili.id}`);
    expect(modalFor(chili.name)).toBeInTheDocument();
    expect(countShown()).toBe(recipes.length);

    await user.keyboard('{Escape}');
    expect(currentUrl).toBe('/recipes');
    expect(modalFor(chili.name)).not.toBeInTheDocument();
    expect(pageTitle()).toBe('All Recipes');
  });

  it('sends an unknown recipe id to the list', () => {
    renderAt('/recipes/not-a-real-recipe');
    expect(currentUrl).toBe('/recipes');
    expect(pageTitle()).toBe('All Recipes');
  });
});

describe('filters in the URL', () => {
  it('applies filters found in the URL and shows them as active', () => {
    renderAt('/recipes?cuisine=Italian&difficulty=easy');
    const filters = { ...emptyFilters(), cuisine: ['Italian'], difficulty: ['easy'] };
    expect(countShown()).toBe(expected({ filters }));
    const active = screen.getByText('Active Filters:').parentElement!;
    expect(within(active).getByText('Italian')).toBeInTheDocument();
    expect(within(active).getByText('easy')).toBeInTheDocument();
  });

  it('ticking and unticking a filter updates the URL and the results', async () => {
    const user = userEvent.setup();
    renderAt('/recipes');
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    await user.click(screen.getByRole('button', { name: 'Difficulty' }));
    await user.click(screen.getByRole('button', { name: 'Easy' }));
    expect(currentUrl).toBe('/recipes?difficulty=easy');
    expect(countShown()).toBe(expected({ filters: { ...emptyFilters(), difficulty: ['easy'] } }));

    await user.click(screen.getByRole('button', { name: 'Hard' }));
    expect(currentUrl).toBe('/recipes?difficulty=easy&difficulty=hard');
    expect(countShown()).toBe(expected({ filters: { ...emptyFilters(), difficulty: ['easy', 'hard'] } }));

    await user.click(screen.getByRole('button', { name: 'Easy' }));
    expect(currentUrl).toBe('/recipes?difficulty=hard');
    expect(countShown()).toBe(expected({ filters: { ...emptyFilters(), difficulty: ['hard'] } }));
  });

  it('ticking filters does not pile up history: one back leaves the list', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getAllByText('SOUPS')[0]);
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    await user.click(screen.getByRole('button', { name: 'Difficulty' }));
    await user.click(screen.getByRole('button', { name: 'Easy' }));
    await user.click(screen.getByRole('button', { name: 'Hard' }));
    expect(currentUrl).toBe('/recipes?category=soup&difficulty=easy&difficulty=hard');

    goBack();
    expect(currentUrl).toBe('/');
  });

  it('removes one filter from its active tag', async () => {
    const user = userEvent.setup();
    renderAt('/recipes?cuisine=Italian&difficulty=easy');
    const active = screen.getByText('Active Filters:').parentElement!;
    await user.click(within(within(active).getByText('Italian')).getByRole('button'));
    expect(currentUrl).toBe('/recipes?difficulty=easy');
    expect(countShown()).toBe(expected({ filters: { ...emptyFilters(), difficulty: ['easy'] } }));
  });

  it('Clear All removes filters, search and category', async () => {
    const user = userEvent.setup();
    renderAt('/recipes?category=soup&q=chili&cuisine=American&difficulty=easy');
    expect(countShown()).toBeLessThan(recipes.length);

    await user.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(currentUrl).toBe('/recipes');
    expect(countShown()).toBe(recipes.length);
    expect(pageTitle()).toBe('All Recipes');
    expect(screen.getByText('None')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search recipes...')).toHaveValue('');
  });

  it('Clear Filters on an empty result brings every recipe back', async () => {
    const user = userEvent.setup();
    renderAt('/recipes?q=zzzz-no-such-recipe');
    expect(screen.getByText('No recipes found matching your criteria')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(currentUrl).toBe('/recipes');
    expect(countShown()).toBe(recipes.length);
  });

  it('repeating the same search does not add history steps', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getAllByText('SOUPS')[0]);
    const box = screen.getByPlaceholderText('Search recipes...');
    await user.type(box, 'chili{Enter}');
    expect(currentUrl).toBe('/recipes?q=chili');
    await user.click(screen.getByTitle('Search'));
    await user.click(screen.getByTitle('Search'));
    expect(currentUrl).toBe('/recipes?q=chili');

    goBack();
    expect(currentUrl).toBe('/recipes?category=soup');
  });

  it('the search box keeps focus after a search so you can keep typing', async () => {
    const user = userEvent.setup();
    renderAt('/recipes');
    const box = screen.getByPlaceholderText('Search recipes...');
    await user.type(box, 'chili{Enter}');
    expect(screen.getByPlaceholderText('Search recipes...')).toHaveFocus();
    await user.type(screen.getByPlaceholderText('Search recipes...'), ' beans{Enter}');
    expect(currentUrl).toBe('/recipes?q=chili+beans');
  });

  it('searching from the list keeps ticked filters, drops the category, and back undoes it', async () => {
    const user = userEvent.setup();
    renderAt('/recipes?category=soup&difficulty=easy');
    const box = screen.getByPlaceholderText('Search recipes...');
    await user.type(box, 'chicken{Enter}');
    expect(currentUrl).toBe('/recipes?q=chicken&difficulty=easy');
    expect(countShown()).toBe(
      expected({ searchQuery: 'chicken', filters: { ...emptyFilters(), difficulty: ['easy'] } })
    );

    goBack();
    expect(currentUrl).toBe('/recipes?category=soup&difficulty=easy');
    expect(screen.getByPlaceholderText('Search recipes...')).toHaveValue('');
  });
});
