<script module lang="ts">
  /** Shared list for the in-flow and dialog versions of a lesson's contents. */
  import type { Component } from 'svelte';
  import type { IconProps } from '@lucide/svelte';

  export interface OutlineShortcut {
    target: number;
    icon: Component<Omit<IconProps, 'icon' | 'iconNode'>>;
    label: string;
  }
</script>

<script lang="ts">
  import { ArrowRight } from '@lucide/svelte';
  import type { LessonItem } from '$lib/core/content/schema';

  interface Props {
    sections: LessonItem['sections'];
    shown: number;
    current: number | undefined;
    shortcuts: OutlineShortcut[];
    onchoose: (target: number) => void;
  }
  let { sections, shown, current, shortcuts, onchoose }: Props = $props();

  const tags = $derived(sections.map((section) => {
    const has = (types: string[]) => section.blocks?.some((block) => types.includes(block.type));
    return [
      has(['map']) ? 'карта' : '',
      has(['decision']) ? 'развилка' : '',
      has(['document']) ? 'документ' : '',
      has(['debate']) ? 'спор' : '',
      has(['argument', 'essay-builder', 'essay']) ? 'эссе' : '',
      has(['system', 'source-compare']) ? 'разбор' : '',
    ].filter(Boolean);
  }));
</script>

{#if shortcuts.length}
  <div class="toc-jumps" role="group" aria-label="Быстрые переходы">
    {#each shortcuts as shortcut (shortcut.label)}
      <button type="button" class="tjump" onclick={() => onchoose(shortcut.target)}>
        <shortcut.icon size={14} aria-hidden="true" />
        {shortcut.label}
      </button>
    {/each}
  </div>
{/if}

<ol class="toc-list">
  {#each sections as section, i (i)}
    <li>
      <button type="button" class="toc-item" class:opened={i < shown}
        aria-current={i === current ? 'location' : undefined} onclick={() => onchoose(i)}>
        <span class="toc-n num" aria-hidden="true">{i + 1}</span>
        <span class="toc-label">
          <strong>{section.title}</strong>
          {#if tags[i]?.length || i === current}
            <span class="toc-tags">
              {#if i === current}<span class="here">Вы здесь</span>{/if}
              {#each tags[i] ?? [] as tag (tag)}<span>{tag}</span>{/each}
            </span>
          {/if}
        </span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </li>
  {/each}
</ol>

<style>
  .toc-jumps { display: flex; flex-wrap: wrap; gap: var(--sp-1); margin-bottom: var(--sp-2); }
  .tjump {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: 44px;
    padding: var(--sp-1) var(--sp-2);
    border-radius: var(--r-full);
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink-2);
    font-size: var(--text-xs);
    font-weight: 650;
    cursor: pointer;
  }
  .tjump :global(svg) { flex: none; color: var(--accent); }
  .toc-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-1); }
  .toc-item {
    width: 100%;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--sp-2);
    min-height: 44px;
    padding: var(--sp-2);
    border: 1px solid transparent;
    border-radius: var(--r-sm);
    background: var(--surface);
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }
  .toc-item:hover { background: var(--surface-2); }
  .toc-item[aria-current='location'] { background: var(--accent-soft); border-color: var(--line-strong); }
  .toc-item :global(svg) { color: var(--ink-2); }
  .toc-n {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border-radius: var(--r-full);
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: 1;
    background: var(--surface-3);
    color: var(--ink-2);
  }
  .toc-item.opened .toc-n { background: var(--accent); color: var(--on-accent); }
  .toc-label { display: grid; gap: var(--sp-1); overflow-wrap: anywhere; }
  .toc-label strong { font-size: var(--text-sm); font-weight: 650; line-height: 1.32; }
  .toc-tags { display: flex; flex-wrap: wrap; gap: var(--sp-1); }
  .toc-tags span {
    font-size: var(--text-2xs);
    font-weight: 650;
    color: var(--ink-2);
    padding: 2px var(--sp-1);
    border-radius: var(--r-xs);
    background: var(--surface-2);
  }
  .toc-tags .here { color: var(--accent); background: var(--surface); }
</style>
