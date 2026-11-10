<script lang="ts">
  import { Button, Card, CodeInput, TextInput } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianStep } from "#lib/constants/guardian.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { GuardianSignInState } from "#lib/stores/guardian-sign-in.svelte.ts";
  import GuardianClosedNotice from "./GuardianClosedNotice.svelte";

  let { state }: { state: GuardianSignInState } = $props();

  const onEmail = $derived(state.step === GuardianStep.EMAIL);
  const stepNumber = $derived(onEmail ? 1 : 2);
</script>

{#if !state.portalOpen}
  <GuardianClosedNotice message={state.portalMessage} onretry={() => state.loadPortal()} />
{:else}
  <Card>
    <form
      class="form"
      onsubmit={(event) => {
        event.preventDefault();
        if (onEmail) void state.sendCode();
        else void state.verify();
      }}
    >
      <header class="head">
        <p class="step">{GuardianText.STEP} {stepNumber} {GuardianText.STEP_OF} 2</p>
        <h1>{GuardianText.SIGN_IN_TITLE}</h1>
      </header>
      {#if onEmail}
        <p class="intro">{GuardianText.SIGN_IN_INTRO}</p>
        <TextInput id="guardian-email" label={GuardianText.EMAIL} value={state.email} maxlength={LIMITS.EMAIL_MAX} showCount error={state.error} oninput={(value) => state.setEmail(value)} />
        <Button label={GuardianText.SEND_CODE} type={ButtonType.SUBMIT} loading={state.busy} disabled={!state.canSendCode} />
      {:else}
        <p class="intro">{GuardianText.CODE_INTRO} <strong>{state.maskedEmail}</strong>. {GuardianText.CODE_HINT}</p>
        {#if state.notice}
          <p class="notice" role="status">{state.notice}</p>
        {/if}
        <CodeInput
          id="guardian-code"
          label={GuardianText.CODE}
          digitLabel={GuardianText.CODE_DIGIT}
          of={GuardianText.STEP_OF}
          length={LIMITS.GUARDIAN_CODE_LENGTH}
          value={state.code}
          disabled={state.busy}
          error={state.error}
          oninput={(value) => state.setCode(value)}
        />
        <Button label={GuardianText.SIGN_IN} type={ButtonType.SUBMIT} loading={state.busy} disabled={!state.canVerify} />
        <div class="actions">
          <Button
            label={state.cooldown > 0 ? `${GuardianText.SEND_AGAIN_IN} ${state.cooldown}${GuardianText.SECONDS_SHORT}` : GuardianText.SEND_AGAIN}
            variant={ButtonVariant.OUTLINE}
            disabled={!state.canResend}
            onclick={() => state.sendCode()}
          />
          <Button label={GuardianText.USE_OTHER_EMAIL} variant={ButtonVariant.GHOST} disabled={state.busy} onclick={() => state.useOtherEmail()} />
        </div>
      {/if}
    </form>
  </Card>
{/if}

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .step {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  h1 {
    margin: 0;
    font-size: var(--text-xl);
  }

  .intro,
  .notice {
    margin: 0;
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
