export class ProgressTree {
  constructor(container) {
    this.container = container;
    this.stages = new Map();
    this.startTime = null;
    this.timerInterval = null;
  }

  render(stages) {
    this.container.innerHTML = '';
    this.stages.clear();
    this.startTime = Date.now();
    
    // Create header with timer
    const header = document.createElement('div');
    header.className = 'progress-header';
    header.innerHTML = `
      <div class="progress-title">Execution Progress</div>
      <div class="progress-timer">00:00</div>
    `;
    this.container.appendChild(header);
    
    // Create stages list
    const list = document.createElement('div');
    list.className = 'progress-list';
    
    stages.forEach(stage => {
      const item = document.createElement('div');
      item.className = 'progress-item pending';
      item.dataset.stageId = stage.id;
      item.innerHTML = `
        <div class="progress-icon">⬜</div>
        <div class="progress-content">
          <div class="progress-label">${stage.label}</div>
          <div class="progress-details"></div>
        </div>
      `;
      list.appendChild(item);
      this.stages.set(stage.id, item);
    });
    
    this.container.appendChild(list);
    this.startTimer();
  }

  updateStage(stageId, status, details = '') {
    const item = this.stages.get(stageId);
    if (!item) return;
    
    // Update status class
    item.classList.remove('pending', 'processing', 'complete', 'error');
    item.classList.add(status);
    
    // Update icon
    const icon = item.querySelector('.progress-icon');
    switch (status) {
      case 'pending': icon.textContent = '⬜'; break;
      case 'processing': icon.innerHTML = '<div class="spinner"></div>'; break;
      case 'complete': icon.textContent = '✅'; break;
      case 'error': icon.textContent = '❌'; break;
    }
    
    // Update details
    if (details) {
      const detailsEl = item.querySelector('.progress-details');
      detailsEl.textContent = details;
    }
  }

  setComplete() {
    this.stopTimer();
    const timer = this.container.querySelector('.progress-timer');
    if (timer) timer.classList.add('complete');
  }

  setFailed(error) {
    this.stopTimer();
    const timer = this.container.querySelector('.progress-timer');
    if (timer) {
      timer.classList.add('error');
      timer.textContent = 'Failed';
    }
    
    // Add error message
    const errorDiv = document.createElement('div');
    errorDiv.className = 'progress-error';
    errorDiv.textContent = error;
    this.container.appendChild(errorDiv);
  }

  startTimer() {
    this.stopTimer();
    const timerEl = this.container.querySelector('.progress-timer');
    
    this.timerInterval = setInterval(() => {
      const elapsed = Date.now() - this.startTime;
      const seconds = Math.floor(elapsed / 1000);
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }, 100);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}
