import { GitCompareArrows } from '@lucide/svelte';
import { defineModule } from '$lib/core/define-module';

const page = () => import('./ComparisonPage.svelte');

export default defineModule({
  id: 'comparison',
  title: 'Сравнение',
  routes: [
    { path: '/practice/compare', tab: 'practice', component: page },
    { path: '/practice/compare/:id', tab: 'practice', component: page },
  ],
  entries: [{
    hub: 'practice',
    title: 'Сравнение',
    description: 'Тезис и две пары фактов · ЕГЭ 2027, № 21',
    icon: GitCompareArrows,
    href: '/practice/compare',
    order: 26,
    tint: 'var(--accent)',
  }],
});
