<script lang="ts">
  import eagle from './ImperialEagle.svg';
  import type { OrderDef } from '$lib/core/achievements';

  interface Props {
    order: OrderDef;
    size?: number;
    locked?: boolean;
  }
  let { order, size = 64, locked = false }: Props = $props();

  // A profile badge and its detail sheet can be on screen at the same time.
  const id = $props.id();
  const gold = '#d7a648';
  const rim = '#875321';
  const silver = '#dddeda';
  const red = '#b51e34';
  const family = $derived(order.id.split('-')[0]);
  const degree = $derived(order.degree?.split(' ')[0]);

  // Draw from the edge in, with narrow piping on the historical ribbons.
  const bands = $derived.by(() => {
    const [edge, stripe, field = stripe] = order.ribbon;
    if (family === 'george') {
      return [{ c: stripe, x: 0 }, { c: edge, x: 1 }, { c: stripe, x: 7 }, { c: edge, x: 13 }];
    }
    if (family === 'stanislav') {
      return [{ c: edge, x: 0 }, { c: stripe, x: 1 }, { c: field, x: 3 }, { c: stripe, x: 5 }, { c: field, x: 7 }];
    }
    if (stripe) return [{ c: field, x: 0 }, { c: edge, x: 1.5 }, { c: field, x: family === 'vladimir' ? 8 : 5 }];
    return [{ c: edge, x: 0 }];
  });
</script>

<svg class="order" class:locked width={size} height={size * 1.25} viewBox="0 0 64 80"
  role="img" aria-label={order.degree ? `${order.title} ${order.degree}` : order.title} stroke-linejoin="round">
  <defs>
    <clipPath id="{id}-ribbon"><path d="M16 3H48V20L32 28 16 20Z" /></clipPath>
  </defs>

  <g clip-path="url(#{id}-ribbon)">
    {#each bands as band (band.x)}
      <rect x={16 + band.x} y="3" width={32 - 2 * band.x} height="26" fill={band.c} />
    {/each}
  </g>
  <path d="M16 3H48V20L32 28 16 20Z" fill="none" stroke="#351f21" stroke-opacity=".55" />
  <rect x="14.5" y="1.5" width="35" height="3" rx="1" fill={gold} stroke={rim} stroke-width=".8" />
  {#if degree}
    <rect x="23.5" y="8" width="17" height="11" rx="2" fill="#f3d288" stroke={rim} stroke-width=".8" />
    <text x="32" y="16.8" text-anchor="middle" font-family="Old Standard TT, Georgia, serif"
      font-size="9.5" font-weight="700" fill="#442822">{degree}</text>
  {/if}

  {#if order.shape === 'eagle'}
    <image href={eagle} x="8" y="22" width="48" height="57.5" />
  {:else}
    <ellipse cx="32" cy="29" rx="3.3" ry="5.3" fill="none" stroke={rim} stroke-width="3.3" />
    <ellipse cx="32" cy="29" rx="3.3" ry="5.3" fill="none" stroke={gold} stroke-width="1.9" />

    <!-- Historical motifs and departures for game achievements: docs/order-art.md. -->
    <g transform="translate(32 54)">
      {#if order.shape === 'medal'}
        <circle r="22.5" fill={gold} stroke={rim} stroke-width="1.2" />
        <circle r="19.4" fill="none" stroke={rim} stroke-width="1.6" stroke-dasharray="1.3 1.75" />
        <circle r="16.8" fill={order.id === 'enlightenment' ? '#eee1c5' : '#f1c970'} stroke={rim} />
        <text y="8.6" text-anchor="middle" font-family="Old Standard TT, Georgia, serif" font-weight="700" font-size="25" fill="#61391a">Ъ</text>

      {:else if order.shape === 'star'}
        {#each [0, 45, 90, 135, 180, 225, 270, 315] as angle (angle)}
          {@const gilded = family === 'vladimir' && angle % 90 !== 0}
          <g transform="rotate({angle})" stroke={gilded ? rim : '#737174'} stroke-width=".9">
            <path d="M-7-10-5-19-3-16 0-25 3-16 5-19 7-10 0-5Z" fill={gilded ? gold : silver} />
            {#if family !== 'andrew'}<path d="M0-22V-12M-4-16-3-12M4-16 3-12" fill="none" />{/if}
          </g>
        {/each}
        {@const band = family === 'andrew' ? '#2b64aa' : family === 'stanislav' ? '#39714b' : red}
        <circle r="14" fill={band} stroke={rim} stroke-width="1.4" />
        {#if family === 'andrew'}
          <circle r="11" fill="#fff6e2" stroke={gold} stroke-width="1.25" />
          <path d="M-6.5-6.5 6.5 6.5M-6.5 6.5 6.5-6.5" stroke={band} stroke-width="4" />
        {:else}
          <circle r="11.6" fill="none" stroke="#f9dfa2" stroke-width="1.4" stroke-linecap="round" stroke-dasharray=".1 3.21" />
          <circle r="9" fill={family === 'vladimir' ? '#232028' : '#fff5db'} stroke={gold} />
          {#if family === 'stanislav'}
            {@render cipher()}
          {:else}
            <path d="M-3-6H3L1.8-1.8 6-3V3L1.8 1.8 3 6H-3L-1.8 1.8-6 3V-3L-1.8-1.8Z" fill={red} stroke={gold} />
          {/if}
        {/if}

      {:else}
        {#if family === 'anna' || family === 'stanislav' || family === 'nevsky'}
          {#each [0, 90, 180, 270] as angle (angle)}
            <g transform="rotate({angle})">
              {#if family === 'anna'}
                <path d="M7-10Q8-20 13-16C19-18 17-11 13-12Q10-13 13-15M10-7Q20-8 16-13"
                  stroke={gold} stroke-width="2.4" fill="none" stroke-linecap="round" />
              {:else}
                <path transform="rotate(45)" fill={gold} stroke={rim} stroke-width=".75"
                  d="M-3-9-8-15-6-15-8-19-2-16-4-20-2-21 0-19 2-21 4-20 2-16 8-19 6-15 8-15 3-9Z" />
              {/if}
            </g>
          {/each}
        {/if}
        {#each [0, 90, 180, 270] as angle (angle)}
          <g transform="rotate({angle})">
            {#if family === 'stanislav'}
              <path d="M-4-4-10-22 0-17 10-22 4-4Z" fill={gold} stroke={rim} />
              <path d="M-3-5-7-19 0-15 7-19 3-5Z" fill={red} stroke="#202a53" stroke-width="1.4" />
              <circle cx="-10" cy="-22" r="1.8" fill={gold} stroke={rim} stroke-width=".8" />
              <circle cx="10" cy="-22" r="1.8" fill={gold} stroke={rim} stroke-width=".8" />
            {:else}
              <path d="M-4-4-10.5-23H10.5L4-4Z" fill={gold} stroke={rim} />
              <path d="M-3-5-8-21H8L3-5Z" fill={family === 'george' ? order.enamel : red}
                stroke={family === 'vladimir' ? '#242128' : rim} stroke-width={family === 'vladimir' ? 1.9 : 0.6} />
            {/if}
          </g>
        {/each}
        <circle r="8.7" fill={gold} stroke={rim} />
        <circle r="7" fill={family === 'vladimir' ? '#242128' : family === 'george' ? red : '#fff6e2'}
          stroke={family === 'stanislav' ? '#39714b' : rim} stroke-width={family === 'stanislav' ? 1.6 : .8} />
        {#if family === 'stanislav'}
          {@render cipher()}
        {:else if family === 'anna'}
          <circle cy="-3.3" r="1.8" fill={gold} stroke={rim} stroke-width=".5" />
          <path d="M-1.8-1.6H1.8L4.2 4H-4.2Z" fill={red} />
          <path d="M0-1V4" stroke="#fff6e2" stroke-width="1.7" />
        {:else if family === 'vladimir'}
          <path d="M-5-4-2-3 0-5 2-3 5-4 3-1H-3Z" fill={gold} />
          <path d="M-3 0H3L4 3 0 5-4 3Z" fill="#fff1d2" />
        {/if}
      {/if}
    </g>
  {/if}
</svg>

{#snippet cipher()}
  <text y="4.3" text-anchor="middle" font-family="Old Standard TT, Georgia, serif" font-size="12" font-weight="700" fill={red}>S</text>
{/snippet}

<style>
  .order { display: block; transition: filter var(--dur-3), opacity var(--dur-3); }
  .locked { filter: grayscale(1) contrast(0.9); opacity: 0.46; }
</style>
