// Only one list is open at a time: opening a list closes the one that was open.
export const listPopovers = $state<{ openId: string | null }>({ openId: null });
