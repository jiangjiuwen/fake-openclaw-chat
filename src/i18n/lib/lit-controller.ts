import { i18n } from "./translate.ts";

export class I18nController {
  private onUpdate: () => void;
  private unsubscribe?: () => void;

  constructor(onUpdate: () => void) {
    this.onUpdate = onUpdate;
  }

  connect() {
    this.unsubscribe = i18n.subscribe(() => {
      this.onUpdate();
    });
  }

  disconnect() {
    this.unsubscribe?.();
  }
}
