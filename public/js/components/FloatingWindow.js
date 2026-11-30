// Reusable floating window: open/close, minimize, drag, animation, responsive.
export class FloatingWindow {
  constructor({ title, content, width, height, id }) {
    this.id = id || `fw-${Math.random().toString(36).slice(2, 9)}`;
    this.el = document.createElement('div');
    this.el.className = 'fw opening';
    this.el.style.left = `${Math.max(12, window.innerWidth / 2 - (width || 380) / 2)}px`;
    this.el.style.top = `${Math.max(80, window.innerHeight / 2 - (height || 460) / 2)}px`;
    if (width) this.el.style.width = `${width}px`;
    if (height) this.el.style.height = `${height}px`;

    this.el.innerHTML = `
      <div class="fw-header" data-drag>
        <span class="fw-title"></span>
        <button class="fw-btn" data-min title="Minimize" aria-label="Minimize">—</button>
        <button class="fw-btn" data-close title="Close" aria-label="Close">×</button>
      </div>
      <div class="fw-body"></div>`;
    this.el.querySelector('.fw-title').textContent = title;
    this.body = this.el.querySelector('.fw-body');
    if (content) { if (typeof content === 'string') this.body.innerHTML = content; else this.body.appendChild(content); }

    this.el.querySelector('[data-min]').addEventListener('click', () => this.toggleMinimize());
    this.el.querySelector('[data-close]').addEventListener('click', () => this.close());
    this._bindDrag(this.el.querySelector('[data-drag]'));

    document.getElementById('floating-root').appendChild(this.el);
    requestAnimationFrame(() => this.el.classList.remove('opening'));
  }

  setContent(content) { if (typeof content === 'string') this.body.innerHTML = content; else { this.body.innerHTML = ''; this.body.appendChild(content); } }
  toggleMinimize() { this.el.classList.toggle('minimized'); }
  open() { this.el.classList.remove('opening'); }
  close() { this.el.classList.add('opening'); setTimeout(() => this.el.remove(), 160); }

  _bindDrag(handle) {
    let dragging = false; let sx = 0; let sy = 0; let ox = 0; let oy = 0;
    const start = (e) => {
      dragging = true;
      const pt = e.touches ? e.touches[0] : e;
      sx = pt.clientX; sy = pt.clientY;
      const r = this.el.getBoundingClientRect(); ox = r.left; oy = r.top;
      e.preventDefault();
    };
    const move = (e) => {
      if (!dragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const nx = ox + (pt.clientX - sx); const ny = oy + (pt.clientY - sy);
      this.el.style.left = `${Math.max(4, Math.min(window.innerWidth - 80, nx))}px`;
      this.el.style.top = `${Math.max(4, Math.min(window.innerHeight - 40, ny))}px`;
    };
    const end = () => { dragging = false; };
    handle.addEventListener('mousedown', start);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    handle.addEventListener('touchstart', start, { passive: false });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end);
  }
}
