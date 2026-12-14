import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { AdminWorkspace } from './admin-workspace';
import { AdminApiService } from '../../services/admin-api.service';
import { AuthService } from '../../services/auth.service';
import { GamificationApiService } from '../../services/gamification-api.service';
import { ChallengeDataService } from '../../services/challenge-data.service';
import { RankingExcelImportService } from '../../services/ranking-excel-import.service';
import { ImageProcessingService } from '../../services/image-processing.service';
import type { AdminDocument } from '../../models/admin';

const document = (): AdminDocument => ({
  general: {
    title: 'Reto',
    description: 'Ventas',
    startAt: '2026-12-01',
    endAt: '2026-12-31',
    goal: null,
    goalUnit: null,
    valuePrecision: 0,
    rankingUnit: 'pts',
  },
  coverKey: null,
  prizes: [],
  settings: {
    metrics: [],
    rules: [],
    minimums: [],
    tieBreakers: [],
    streak: null,
    goalMetric: null,
    missions: [],
    badges: [],
    duels: [],
    mode: 'accumulated',
    columns: {},
    showTeams: false,
    showDuels: false,
    showPhotos: true,
    anonymousFrom: null,
    hiddenMetrics: [],
    tvInterval: 9,
    tvLimit: 10,
    updateDays: [],
  },
});

describe('admin draft persistence', () => {
  const api = { companies: vi.fn(() => of([])), save: vi.fn(), publish: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AdminApiService, useValue: api },
        ...[
          AuthService,
          GamificationApiService,
          ChallengeDataService,
          RankingExcelImportService,
          ImageProcessingService,
        ].map((provide) => ({ provide, useValue: {} })),
        { provide: Router, useValue: {} },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              data: { adminSection: 'reto' },
              queryParamMap: convertToParamMap({}),
              paramMap: convertToParamMap({}),
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(AdminWorkspace, { set: { template: '', imports: [] } });
  });
  it('previews only news that the published privacy settings allow in the portal',()=>{
    const workspace=TestBed.createComponent(AdminWorkspace).componentInstance;
    workspace.publishedSettings.set({...document().settings,hiddenMetrics:['private_sales']});
    workspace.preview.set({previewToken:'proof',entries:[],warnings:[],projection:{news:[
      {text:'Récord privado',priority:6,metric:'private_sales'},
      {text:'Récord público',priority:6,metric:'sales'},
    ]}});
    expect(workspace.previewNews().map(item=>item.text)).toEqual(['Récord público']);
  });
  it('saves edits made while an earlier save is in flight before allowing navigation', async () => {
    const first = new Subject<{ revision: string }>();
    api.save.mockReturnValueOnce(first).mockReturnValueOnce(of({ revision: 'revision-2' }));
    const fixture = TestBed.createComponent(AdminWorkspace);
    const workspace = fixture.componentInstance;
    workspace.challengeId.set('reto');
    workspace.revision.set('revision-0');
    workspace.change(document());
    const pending = workspace.flush();
    workspace.change({ ...document(), general: { ...document().general, title: 'Último cambio' } });
    first.next({ revision: 'revision-1' });
    first.complete();
    await pending;
    expect(api.save).toHaveBeenCalledTimes(2);
    expect(api.save.mock.calls[1][1].general.title).toBe('Último cambio');
    expect(api.save.mock.calls[1][2]).toBe('revision-1');
    expect(workspace.dirty()).toBe(false);
    expect(workspace.revision()).toBe('revision-2');
    expect(api.publish).not.toHaveBeenCalled();
    fixture.destroy();
  });
  it('retains the unsaved draft and stops overwriting after a revision conflict', async () => {
    api.save.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { error: 'Conflicto de revisión' } }),
      ),
    );
    const fixture = TestBed.createComponent(AdminWorkspace);
    const workspace = fixture.componentInstance;
    workspace.challengeId.set('reto');
    workspace.revision.set('old');
    workspace.change(document());
    await expect(workspace.flush()).rejects.toBeDefined();
    expect(workspace.dirty()).toBe(true);
    expect(workspace.saveStatus()).toBe('Error al guardar');
    await expect(workspace.flush()).rejects.toThrow('Recarga');
    expect(api.save).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });
});
