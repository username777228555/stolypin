<script lang="ts">
  import type { Snippet } from 'svelte';
  import { navigate } from '$lib/core/router.svelte';
  import { haptic } from '$lib/core/platform';

  interface Props {
    href?: string;
    onclick?: () => void;
    padding?: 'none' | 'sm' | 'md' | 'lg';
    tone?: 'default' | 'accent' | 'gold' | 'sunken' | 'ink';
    class?: string;
    style?: string;
    children?: Snippet;
  }
  let { href, onclick, padding = 'md', tone = 'default', class: cls = '', style, children }: Props = $props();
  const interactive = $derived(!!href || !!onclick);

  function activate() {
    haptic('tap');
    onclick?.();
    if (href) navigate(href);
  }
</script>

{#if interactive}
  <div
    class="card pad-{padding} {tone} interactive {cls}"
    {style}
    role="button"
    tabindex="0"
    onclick={activate}
    onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), activate())}
  >
    {@render children?.()}
  </div>
{:else}
  <div class="card pad-{padding} {tone} {cls}" {style}>
    {@render children?.()}
  </div>
{/if}

<style>
  .card {
    position: relative;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
    min-width: 0;
  }
  .pad-none { padding: 0; overflow: hidden; }
  .pad-sm { padding: var(--sp-3); }
  .pad-md { padding: var(--sp-4); }
  .pad-lg { padding: var(--sp-6); }
  .accent { background: var(--accent-soft); border-color: color-mix(in srgb, var(--accent) 18%, transparent); }
  .gold { background: var(--gold-soft); border-color: color-mix(in srgb, var(--gold) 30%, transparent); }
  :global([data-winter='gzhel']) .gold {
    background: linear-gradient(155deg, var(--surface) 0%, var(--gold-soft) 100%);
    border-color: color-mix(in srgb, var(--winter-orn-1) 34%, var(--line));
    box-shadow: var(--shadow-1), inset 0 1px 0 color-mix(in srgb, #ffffff 65%, transparent);
  }
  :global([data-theme='dark'][data-winter='gzhel']) .gold {
    background: linear-gradient(155deg, #172d54 0%, #122240 100%);
    border-color: rgba(138, 190, 255, 0.34);
    box-shadow: var(--shadow-1), inset 0 1px 0 rgba(176, 214, 255, 0.14);
  }
  :global([data-winter='khokhloma']) .gold {
    background: linear-gradient(155deg, var(--surface) 0%, var(--gold-soft) 100%);
    border-color: color-mix(in srgb, var(--gold) 48%, var(--line));
  }
  :global([data-theme='dark'][data-winter='khokhloma']) .gold {
    background: linear-gradient(155deg, #2b1d0c 0%, #1c1308 100%);
    border-color: rgba(236, 184, 61, 0.42);
  }
  .sunken { background: var(--surface-2); box-shadow: none; }
  .ink { background: var(--ink); color: var(--ink-inv); border-color: transparent; }
  .interactive {
    cursor: pointer;
    transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease;
    user-select: none;
  }
  @media (hover: hover) {
    .interactive:hover { transform: translateY(-1px); box-shadow: var(--shadow-2); border-color: var(--line-strong); }
  }
  .interactive:active { transform: scale(0.985); }
</style>
