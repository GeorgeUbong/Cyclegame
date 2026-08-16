const KEY_ACTIONS = {
  ArrowUp: 'forward',
  ArrowDown: 'backward',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

export class InputManager {
  constructor() {
    this.keys = { forward: false, backward: false, left: false, right: false };
    this.handleKeyChange = this.handleKeyChange.bind(this);

    window.addEventListener('keydown', this.handleKeyChange);
    window.addEventListener('keyup', this.handleKeyChange);
  }

  handleKeyChange(event) {
    const action = KEY_ACTIONS[event.code];
    if (action) {
      this.keys[action] = event.type === 'keydown';
    }
  }
}
