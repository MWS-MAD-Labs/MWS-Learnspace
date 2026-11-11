<script lang="ts">
  import { BRAND_IMAGE, BrandMark, brandClearSpace, brandWidth } from "#lib/utils/brand.ts";

  type Props = { mark?: BrandMark; width?: number; label: string };

  let { mark = BrandMark.LOGO, width = 180, label }: Props = $props();

  const size = $derived(brandWidth(mark, width));
  const space = $derived(brandClearSpace(mark, size));
</script>

<span class="brand" style:padding="{space}px">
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
