const MIN_SECONDS = 10;
const MAX_SECONDS = 86400;
function validateSettings(input) {
  if (!input || typeof input !== 'object') throw new Error('Cấu hình không hợp lệ.');
  if (!Array.isArray(input.targets) || input.targets.length > 100) throw new Error('Danh sách ứng dụng không hợp lệ.');
  const seen = new Set();
  const targets = input.targets.map(t => {
    if (!t || typeof t.id !== 'string' || !t.id || t.id.length > 4096 || typeof t.name !== 'string' || t.name.length > 200) throw new Error('Ứng dụng không hợp lệ.');
    if (seen.has(t.id)) throw new Error('Ứng dụng bị trùng.');
    seen.add(t.id);
    if (!Number.isInteger(t.seconds) || t.seconds < MIN_SECONDS || t.seconds > MAX_SECONDS) throw new Error('Chu kỳ phải từ 10 giây đến 24 giờ.');
    return { id: t.id, name: t.name, seconds: t.seconds, enabled: !!t.enabled };
  });
  return { preventSleep: !!input.preventSleep, keepDisplay: !!input.keepDisplay, targets };
}
class Scheduler {
  constructor({pulse, onResult, now = Date.now}) {
    this.pulse = pulse; this.onResult = onResult; this.now = now;
    this.jobs = []; this.running = false; this.generation = 0; this.busy = false;
  }
  start(targets) {
    this.generation++; this.running = true;
    this.jobs = targets.filter(t => t.enabled).map(t => ({...t, nextAt: this.now() + t.seconds * 1000}));
  }
  stop() { this.running = false; this.generation++; this.jobs = []; }
  defer() { for (const job of this.jobs) job.nextAt = this.now() + job.seconds * 1000; }
  async tick() {
    if (!this.running || this.busy) return;
    this.busy = true;
    const generation = this.generation;
    try {
      for (const job of this.jobs) {
        if (!this.running || generation !== this.generation) break;
        if (job.nextAt > this.now()) continue;
        // No bursts after a late timer, wake, or slow helper.
        job.nextAt = this.now() + job.seconds * 1000;
        let result;
        try { result = await this.pulse(job.id); } catch (e) { result = {error: e.message}; }
        if (this.running && generation === this.generation) this.onResult(job, result);
      }
    } finally { this.busy = false; }
  }
}
module.exports = {Scheduler, validateSettings};
