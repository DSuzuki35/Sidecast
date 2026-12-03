const PLATFORMS = new Set(['twitch', 'youtube', 'kick']);
const clean = (value, limit) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, limit) : '';
const fallbackName = name => name && name.toLowerCase() !== 'anonymous' ? name.toLowerCase() : '';

export function chatUser(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || !PLATFORMS.has(message.platform)) return null;
  const userId = clean(message.userId, 200), name = clean(message.name, 100);
  if (!userId && !fallbackName(name)) return null;
  return {platform: message.platform, userId, name};
}

export function hiddenUserKey(value) {
  const user = chatUser(value);
  return user ? JSON.stringify([user.platform, user.userId ? 'id' : 'name', user.userId || fallbackName(user.name)]) : '';
}

export function normalizeHiddenUsers(value) {
  if (!Array.isArray(value)) return [];
  const users = [], seen = new Set();
  for (const entry of value) {
    const user = chatUser(entry);
    if (!user) continue;
    const key = hiddenUserKey(user);
    if (seen.has(key)) continue;
    seen.add(key); users.push(user);
    if (users.length === 500) break;
  }
  return users;
}

export function isUserHidden(message, hiddenUsers) {
  const user = chatUser(message);
  if (!user || !Array.isArray(hiddenUsers)) return false;
  return hiddenUsers.some(entry => {
    const hidden = chatUser(entry);
    if (!hidden || hidden.platform !== user.platform) return false;
    // Opaque account IDs take precedence over names, which can change or be shared.
    if (user.userId && hidden.userId) return user.userId === hidden.userId;
    const name = fallbackName(user.name);
    return !!name && name === fallbackName(hidden.name);
  });
}
