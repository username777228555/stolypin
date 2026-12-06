<script lang="ts">
  import { initials } from '$lib/core/utils/format';
  interface Props {
    name: string;
    color?: string;
    image?: string;
    size?: number;
  }
  let { name, color = 'var(--accent)', image, size = 44 }: Props = $props();
</script>

<span class="av" style:--c={color} style:--s="{size}px">
  {#if image}
    <img src={image} alt="" loading="lazy" />
  {:else}
    <span class="cn-roman">{initials(name)}</span>
  {/if}
</span>

<style>
  .av {
    width: var(--s);
    height: var(--s);
    flex: 0 0 auto;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: calc(var(--s) * 0.38);
    line-height: 1;
    color: color-mix(in srgb, var(--c) 85%, var(--ink));
    background: color-mix(in srgb, var(--c) 15%, var(--surface));
    border: 1.5px solid color-mix(in srgb, var(--c) 35%, transparent);
    contain: layout paint;
  }
  /* Portraits are pre-cropped around the face (scripts/media); for other images keep the head in frame. */
  img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 22%; }
</style>
