import { MessagesSquare } from '@lucide/svelte';
import { defineModule } from '$lib/core/define-module';

const page = () => import('./OralPage.svelte');

export default defineModule({
  id: 'oral',
  title: 'Устный тур',
  routes: [
    { path: '/practice/oral', tab: 'practice', component: page },
    { path: '/practice/oral/:id', tab: 'practice', component: page },
  ],
  entries: [{
    hub: 'practice',
    title: 'Устный тур',
    description: 'Доклад по источнику и вопросы · модель ВсОШ',
    icon: MessagesSquare,
    href: '/practice/oral',
    order: 27,
    tint: 'var(--accent)',
  }],
});
