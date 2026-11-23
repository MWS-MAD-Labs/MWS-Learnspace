<script lang="ts">
  import { Badge, ScoreMeter } from "#lib/components/ui/index.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import { scoreTone } from "#lib/utils/iep-report.ts";

  // A score as the bar, a small 4/5 and one word for it ("Consistent"): no sentence to read.
  let { value }: { value: number } = $props();
</script>

<ScoreMeter {value} max={LIMITS.IEP_SCORE_MAX} label="{IepReportText.SCORE} {value} {IepReportText.SCORE_OF} {LIMITS.IEP_SCORE_MAX}" text="{value}/{LIMITS.IEP_SCORE_MAX}" />
<Badge label={scoreName(value)} tone={scoreTone(value)} dot={false} />
