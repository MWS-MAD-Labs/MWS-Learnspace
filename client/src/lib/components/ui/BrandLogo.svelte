<script lang="ts">
  import { BRAND_IMAGE, BrandMark, brandClearSpace, brandWidth } from "#lib/utils/brand.ts";

  // `padded` false leaves the clear space to the place that holds the logo, such as the header of the sidebar.
  type Props = { mark?: BrandMark; width?: number; label: string; padded?: boolean };

  let { mark = BrandMark.LOGO, width = 180, label, padded = true }: Props = $props();

  const size = $derived(brandWidth(mark, width));
  const space = $derived(brandClearSpace(mark, size));
</script>

<span class="brand" style:padding={padded ? `${space}px` : undefined}>
  <img src={BRAND_IMAGE[mark]} alt={label} width={size} />
</span>

<style lang="scss">
  .brand {
    display: inline-flex;
  }

  img {
    display: block;
    height: auto;
  }
</style>
