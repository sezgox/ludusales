import { Directive, ElementRef, inject, signal } from '@angular/core';

@Directive({
  selector: '[fileDrop]',
  host: {
    '(dragover)': 'drag($event)',
    '(dragleave)': 'dragging.set(false)',
    '(drop)': 'drop($event)',
    '[class.is-dragging]': 'dragging()',
  },
})
export class FileDrop {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly dragging = signal(false);
  drag(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }
  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const input = this.element.nativeElement.querySelector<HTMLInputElement>('input[type=file]');
    if (!input || input.disabled || !event.dataTransfer?.files.length) return;
    input.files = event.dataTransfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
