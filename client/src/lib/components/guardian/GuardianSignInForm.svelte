<script lang="ts">
  import { Button, Card, TextInput } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianStep } from "#lib/constants/guardian.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { GuardianSignInState } from "#lib/stores/guardian-sign-in.svelte.ts";

  let { state }: { state: GuardianSignInState } = $props();

  const onEmail = $derived(state.step === GuardianStep.EMAIL);
</script>

<Card>
  <form
    class="form"
    onsubmit={(event) => {
      event.preventDefault();
      if (onEmail) void state.sendCode();
      else void state.verify();
    }}
  >
    <h1>{GuardianText.SIGN_IN_TITLE}</h1>
    {#if onEmail}
      <p class="intro">{GuardianText.SIGN_IN_INTRO}</p>
      <TextInput id="guardian-email" label={GuardianText.EMAIL} value={state.email} maxlength={LIMITS.EMAIL_MAX} showCount error={state.error} oninput={(value) => state.setEmail(value)} />
      <Button label={GuardianText.SEND_CODE} type={ButtonType.SUBMIT} loading={state.busy} disabled={!state.canSendCode} />
    {:else}
      <p class="intro">{GuardianText.CODE_INTRO} <strong>{state.email.trim()}</strong>. {GuardianText.CODE_HINT}</p>
      {#if state.notice}
        <p class="notice" role="status">{state.notice}</p>
      {/if}
      <TextInput id="guardian-code" label={GuardianText.CODE} value={state.code} maxlength={LIMITS.GUARDIAN_CODE_LENGTH} showCount error={state.error} oninput={(value) => state.setCode(value)} />
      <div class="actions">
        <Button label={GuardianText.SIGN_IN} type={ButtonType.SUBMIT} loading={state.busy} disabled={!state.canVerify} />
        <Button label={GuardianText.SEND_AGAIN} variant={ButtonVariant.OUTLINE} disabled={state.busy} onclick={() => state.sendCode()} />
        <Button label={GuardianText.USE_OTHER_EMAIL} variant={ButtonVariant.GHOST} disabled={state.busy} onclick={() => state.useOtherEmail()} />
      </div>
    {/if}
  </form>
</Card>

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h1 {
    margin: 0;
    font-size: var(--text-lg);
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
