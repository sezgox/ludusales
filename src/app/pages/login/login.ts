import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ContactForm } from '@components/contact-form/contact-form';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { NgOptimizedImage } from '@angular/common';

type LoginMode = 'access-code' | 'contact';
type LoginStatus = 'idle' | 'submitting' | 'error';

@Component({
  selector: 'app-login',
  imports: [ContactForm, ReactiveFormsModule, RouterLink, NgOptimizedImage],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly authService = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly mode = signal<LoginMode>('access-code');
  readonly status = signal<LoginStatus>('idle');
  readonly form = this.formBuilder.nonNullable.group({
    accessCode: ['', Validators.required],
  });

  showContactForm(): void {
    this.mode.set('contact');
    this.status.set('idle');
    this.focusTitle();
  }

  showAccessCodeForm(): void {
    this.mode.set('access-code');
    this.status.set('idle');
    this.focusTitle();
  }

  clearError(): void {
    if (this.status() === 'error') this.status.set('idle');
  }

  private focusTitle(): void {
    afterNextRender(
      () => this.element.nativeElement.querySelector<HTMLElement>('#login-title')?.focus(),
      { injector: this.injector },
    );
  }

  async submit(): Promise<void> {
    if (this.status() === 'submitting') return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.status.set('submitting');

    try {
      const session = await firstValueFrom(
        this.authService.login(this.form.controls.accessCode.value),
      );
      await this.router.navigateByUrl(session.role === 'superuser' ? '/admin' : '/dashboard');
    } catch (error) {
      console.error('Unable to log in', error);
      this.status.set('error');
    }
  }
}
