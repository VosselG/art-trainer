(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ArtTrainerStorage = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LOCK_KEY = 'art-trainer-data-operation-lock';

  function create(host, options = {}) {
    host = host || (typeof window !== 'undefined' ? window : null);
    const now = typeof options.now === 'function' ? options.now : () => Date.now();
    const tabId = String(options.tabId || `tab-${Math.random().toString(36).slice(2)}`);
    const overlay = new Map();
    let native = null;
    let readError = null;
    let writeError = null;
    let sessionOnlyMode = false;
    let retryFence = false;
    let retryInProgress = false;
    let retryWritePermit = false;
    try { native = host ? host.localStorage : null; }
    catch (error) { readError = error; }
    let readAvailable = !!native;
    let writeAvailable = !!native;

    function normalizeKey(key) { return String(key); }
    function lock() {
      if (!native || readError) return null;
      try {
        const raw = native.getItem(LOCK_KEY);
        if (!raw) return null;
        const value = JSON.parse(raw);
        return value && typeof value === 'object' && Number.isFinite(value.expiresAtMs) ? value : null;
      } catch (_) { return null; }
    }
    function hasForeignLock() {
      const value = lock();
      return !!(value && value.owner !== tabId && value.expiresAtMs > now());
    }
    function getItem(key) {
      key = normalizeKey(key);
      if (overlay.has(key)) return overlay.get(key);
      // A denied localStorage getter is a clean, session-only starting point.
      // Once a native handle exists, however, a failed read must reach the
      // owning store so it can block fabricated defaults for damaged data.
      if (!native) return null;
      if (readError) throw readError;
      try { readAvailable = true; return native.getItem(key); }
      catch (error) { readAvailable = false; readError = error; throw error; }
    }
    function setItem(key, value) {
      key = normalizeKey(key); value = String(value);
      if (hasForeignLock()) throw new Error('A restore is active in another Art Trainer tab. Reload after it finishes.');
      if (!sessionOnlyMode && !retryFence && native && writeAvailable && !readError) {
        try { native.setItem(key, value); overlay.delete(key); return true; }
        catch (error) { writeAvailable = false; writeError = error; }
      }
      overlay.set(key, value);
      return false;
    }
    function removeItem(key) {
      key = normalizeKey(key);
      if (hasForeignLock()) throw new Error('A restore is active in another Art Trainer tab. Reload after it finishes.');
      if (!sessionOnlyMode && !retryFence && native && writeAvailable && !readError) {
        try { native.removeItem(key); overlay.delete(key); return true; }
        catch (error) { writeAvailable = false; writeError = error; }
      }
      overlay.set(key, null);
      return false;
    }
    // Transaction and recovery code must bypass the overlay. The ordinary
    // methods intentionally retain an in-memory copy after quota failures so
    // drawing and coherent exports can continue, but that copy is not durable.
    function getDurableItem(key) {
      key = normalizeKey(key);
      if (!native || readError) throw new Error('Native browser storage is not readable.');
      try { const value = native.getItem(key); readAvailable = true; return value; }
      catch (error) { readAvailable = false; readError = error; throw error; }
    }
    function setItemDurable(key, value) {
      key = normalizeKey(key); value = String(value);
      if (!native || (!writeAvailable && !retryWritePermit) || readError) throw new Error('Native browser storage is not durably writable.');
      if (hasForeignLock()) throw new Error('A restore is active in another Art Trainer tab. Reload after it finishes.');
      try {
        native.setItem(key, value);
        if (native.getItem(key) !== value) throw new Error(`Native storage did not retain ${key}.`);
        writeAvailable = true; overlay.delete(key); return true;
      } catch (error) { writeAvailable = false; writeError = error; throw error; }
    }
    function removeItemDurable(key) {
      key = normalizeKey(key);
      if (!native || (!writeAvailable && !retryWritePermit) || readError) throw new Error('Native browser storage is not durably writable.');
      if (hasForeignLock()) throw new Error('A restore is active in another Art Trainer tab. Reload after it finishes.');
      try {
        native.removeItem(key);
        if (native.getItem(key) !== null) throw new Error(`Native storage did not remove ${key}.`);
        writeAvailable = true; overlay.delete(key); return true;
      } catch (error) { writeAvailable = false; writeError = error; throw error; }
    }
    function clear() {
      if (!native || !writeAvailable || hasForeignLock()) throw new Error('Storage cannot be cleared safely.');
      native.clear(); overlay.clear();
    }
    function keys() {
      const out = new Set();
      if (native && !readError) {
        try { for (let i = 0; i < native.length; i++) { const key = native.key(i); if (key !== null) out.add(key); } }
        catch (error) { readAvailable = false; readError = error; }
      }
      for (const key of overlay.keys()) out.add(key);
      return Array.from(out);
    }
    function durableKeys() {
      if (!native || readError) throw new Error('Native browser storage is not readable.');
      const out=[];
      try { for (let i=0;i<native.length;i++) { const key=native.key(i); if(key!==null)out.push(key); } readAvailable=true; return out; }
      catch(error) { readAvailable=false; readError=error; throw error; }
    }
    function snapshotRaw(allowlist) {
      const out = Object.create(null);
      for (const key of allowlist || keys()) out[key] = getItem(key);
      return out;
    }
    function acquireLock(ttlMs = 30000) {
      if (!native || (!writeAvailable && !retryWritePermit) || hasForeignLock()) return false;
      const token = JSON.stringify({ owner: tabId, expiresAtMs: now() + Math.max(1000, Number(ttlMs) || 30000) });
      try { native.setItem(LOCK_KEY, token); return true; }
      catch (error) { writeAvailable = false; writeError = error; return false; }
    }
    function refreshLock(ttlMs = 30000) {
      const current = lock();
      if (!current || current.owner !== tabId) return false;
      return acquireLock(ttlMs);
    }
    function releaseLock() {
      const current = lock();
      if (!current || current.owner !== tabId || !native) return false;
      try { native.removeItem(LOCK_KEY); return true; } catch (_) { return false; }
    }
    function state() {
      const status = !readAvailable || sessionOnlyMode ? 'session-only' : (retryFence || !writeAvailable || overlay.size ? 'unsaved-changes' : 'saved-locally');
      return { status, readAvailable, writeAvailable, sessionOnlyMode, retryFence, retryInProgress, dirtyKeyCount: overlay.size, readError: readError ? String(readError.message || readError) : null, writeError: writeError ? String(writeError.message || writeError) : null, operationLocked: hasForeignLock() };
    }
    function stageSessionItem(key, value) { key=normalizeKey(key); overlay.set(key,value===null?null:String(value)); }
    function enableSessionOnlyMode() { sessionOnlyMode=true; }
    function retryNativeAccess() {
      if (!native) {
        try { native = host ? host.localStorage : null; }
        catch (error) { readError=error; readAvailable=false; return {ok:false,status:'session-only',error}; }
      }
      if (!native) return {ok:false,status:'session-only',error:new Error('Native browser storage is unavailable.')};
      try { native.getItem(LOCK_KEY); readError=null; readAvailable=true; return {ok:true,status:'readable'}; }
      catch (error) { readError=error; readAvailable=false; return {ok:false,status:'session-only',error}; }
    }
    function prepareDurableRetry() {
      if (retryInProgress) return {ok:false,status:'retry-active',error:new Error('A storage retry is already in progress.')};
      const access=retryNativeAccess();
      if (!access.ok) return access;
      retryFence=true;
      retryInProgress=true;
      retryWritePermit=true;
      return {ok:true,status:'readable'};
    }
    function completeDurableRetry() { sessionOnlyMode=false; retryFence=false; retryInProgress=false; retryWritePermit=false; writeAvailable=true; writeError=null; }
    function endDurableRetry() { retryInProgress=false; retryWritePermit=false; }
    function clearOverlay(keysToClear) { for (const key of keysToClear || []) overlay.delete(normalizeKey(key)); }
    function retryWrites() {
      return { ok:false, status:'transaction-required', error:new Error('Retry current data through DataTransaction so the durable journal protects recovery.') };
    }
    return { getItem, setItem, removeItem, stageSessionItem, enableSessionOnlyMode, prepareDurableRetry, completeDurableRetry, endDurableRetry, clearOverlay, getDurableItem, setItemDurable, removeItemDurable, clear, keys, durableKeys, get length() { return keys().length; }, key(index) { return keys()[Number(index)] ?? null; }, snapshotRaw, state, hasForeignLock, acquireLock, refreshLock, releaseLock, retryWrites, LOCK_KEY };
  }

  return { LOCK_KEY, create, acquire: create };
});
