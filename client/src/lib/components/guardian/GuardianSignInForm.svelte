<script lang="ts">
  import { Button, InlineLoader, TextInput } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianStep } from "#lib/constants/guardian.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { GuardianSignInState } from "#lib/stores/guardian-sign-in.svelte.ts";
  import GuardianClosedNotice from "./GuardianClosedNotice.svelte";

  let { state }: { state: GuardianSignInState } = $props();

  const onEmail = $derived(state.step === GuardianStep.EMAIL);
</script>

{#if state.linking}
  <InlineLoader label={GuardianText.LINK_SIGNING_IN} />
{:else if !state.portalOpen}
  <GuardianClosedNotice message={state.portalMessage} onretry={() => state.loadPortal()} />
{:else}
  <form
    class="form"
    onsubmit={(event) => {
      event.preventDefault();
      void state.sendLink();
    }}
  >
    {#if onEmail}
      <div class="head">
        <h1>{GuardianText.SIGN_IN_HEADLINE}</h1>
        <p class="intro">{GuardianText.SIGN_IN_INTRO}</p>
      </div>
      <TextInput id="guardian-email" label={GuardianText.EMAIL} value={state.email} maxlength={LIMITS.EMAIL_MAX} showCount error={state.error} oninput={(value) => state.setEmail(value)} />
      <Button label={GuardianText.SEND_LINK} type={ButtonType.SUBMIT} loading={state.busy} disabled={!state.canSendLink} />
    {:else}
      <div class="head">
        <h1>{GuardianText.SENT_HEADLINE}</h1>
        <p class="intro">{GuardianText.SENT_INTRO} <strong>{state.maskedEmail}</strong></p>
      </div>
      <div class="actions">
        <Button
          label={state.cooldown > 0 ? `${GuardianText.SEND_AGAIN_IN} ${state.cooldown}${GuardianText.SECONDS_SHORT}` : GuardianText.SEND_AGAIN}
          variant={ButtonVariant.GHOST}
          disabled={!state.canResend}
          onclick={() => state.sendLink()}
        />
        <Button label={GuardianText.USE_OTHER_EMAIL} variant={ButtonVariant.GHOST} disabled={state.busy} onclick={() => state.useOtherEmail()} />
      </div>
      <p class="spam">{GuardianText.LINK_NOTE}</p>
    {/if}
  </form>
{/if}

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    text-align: center;
  }

  h1 {
    margin: 0;
    font-size: var(--text-2xl);
    line-height: 1.25;
  }

  .intro,
  .spam {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  .spam {
    text-align: center;
    font-size: var(--text-xs);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2);
  }
</style>
