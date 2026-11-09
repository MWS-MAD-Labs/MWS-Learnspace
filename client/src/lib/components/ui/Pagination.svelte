<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { PaginationText } from "#lib/constants/copy.ts";
  import { PageSize } from "#lib/constants/ui.ts";
  import type { PageSlice } from "#lib/utils/table.ts";
  import IconButton from "./IconButton.svelte";
  import Select from "./Select.svelte";

  type Props = {
    id: string;
    slice: Pick<PageSlice<unknown>, "page" | "totalPages" | "total" | "start" | "end">;
    pageSize: PageSize;
    onpage: (page: number) => void;
    onpagesize: (size: PageSize) => void;
  };

  let { id, slice, pageSize, onpage, onpagesize }: Props = $props();

  const sizeOptions = Object.values(PageSize).map((size) => ({ value: size, label: size }));
</script>

<nav class="pagination" aria-label={PaginationText.NAVIGATION}>
  <p class="range" aria-live="polite">{slice.start}-{slice.end} {PaginationText.OF} {slice.total}</p>
  <div class="controls">
    <div class="size">
      <Select id="{id}-size" label={PaginationText.PAGE_SIZE} options={sizeOptions} value={pageSize} hideLabel onchange={onpagesize} />
    </div>
    <div class="steps">
      <IconButton label={PaginationText.PREVIOUS} icon={ChevronLeft} disabled={slice.page <= 1} onclick={() => onpage(slice.page - 1)} />
      <IconButton label={PaginationText.NEXT} icon={ChevronRight} disabled={slice.page >= slice.totalPages} onclick={() => onpage(slice.page + 1)} />
    </div>
  </div>
</nav>

<style lang="scss">
  .pagination {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .range {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .controls,
  .steps {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .controls {
    min-width: 0;
  }

  .steps {
    flex-shrink: 0;
  }

  .size {
    width: 5rem;
    min-width: 0;
    flex-shrink: 0;
  }

  .size :global(.field) {
    min-width: 0;
  }

  .size :global(.trigger) {
    width: 100%;
    min-width: 0;
  }
</style>
