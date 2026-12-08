import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ApiUrlService } from './api-url.service';
import type { AdminDocument, CompanySummary, DraftResponse, Team } from '../models/admin';
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly urls = inject(ApiUrlService);
  private readonly options = { withCredentials: true } as const;
  private base(id: string) {
    return '/superuser/gamifications/' + encodeURIComponent(id);
  }
  companies() {
    return this.http
      .get<{
        companies: CompanySummary[];
      }>(this.urls.endpoint('/superuser/companies'), this.options)
      .pipe(map((r) => r.companies));
  }
  draft(id: string) {
    return this.http.get<DraftResponse>(
      this.urls.endpoint(this.base(id) + '/configuration-draft'),
      this.options,
    );
  }
  save(id: string, document: AdminDocument, revision: string) {
    return this.http.put<{ revision: string }>(
      this.urls.endpoint(this.base(id) + '/configuration-draft'),
      { document, revision },
      this.options,
    );
  }
  publish(id: string, revision: string) {
    return this.http.post<{ revision: string }>(
      this.urls.endpoint(this.base(id) + '/publish-configuration'),
      { revision },
      this.options,
    );
  }
  teams(company: string) {
    return this.http
      .get<{
        teams: Team[];
      }>(this.urls.endpoint('/superuser/companies/' + company + '/teams'), this.options)
      .pipe(map((r) => r.teams));
  }
  saveTeam(company: string, team: Team) {
    return this.http.put(
      this.urls.endpoint('/superuser/companies/' + company + '/teams/' + team.id),
      team,
      this.options,
    );
  }
  profile(company: string) {
    return this.http.get<{ columns: Record<string, string> }>(
      this.urls.endpoint('/superuser/companies/' + company + '/import-profile'),
      this.options,
    );
  }
  saveProfile(company: string, columns: Record<string, string>) {
    return this.http.put(
      this.urls.endpoint('/superuser/companies/' + company + '/import-profile'),
      { columns },
      this.options,
    );
  }
  regenerate(company: string) {
    return this.http.post<{ accessCode: string }>(
      this.urls.endpoint('/superuser/companies/' + company + '/access-code'),
      {},
      this.options,
    );
  }
  image(id: string, blob: Blob) {
    return this.http.put<{ key: string; url: string }>(
      this.urls.endpoint(this.base(id) + '/draft-image'),
      blob,
      { ...this.options, headers: { 'Content-Type': 'image/webp' } },
    );
  }
  media(key: string) {
    return this.urls.endpoint('/media/' + key);
  }
  award(id: string, badgeId: string, code: string) {
    return this.http.post(
      this.urls.endpoint(this.base(id) + '/manual-badges'),
      { badgeId, code },
      this.options,
    );
  }
}
