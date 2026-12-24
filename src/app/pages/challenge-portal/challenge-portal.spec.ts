import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import axe from 'axe-core';
import { ChallengePortal } from './challenge-portal';
import { AuthService } from '../../services/auth.service';
import { GamificationApiService } from '../../services/gamification-api.service';
import { GamificationStore } from '../../services/gamification.store';
import { ChallengeDataService } from '../../services/challenge-data.service';
import type { GamificationDetail } from '../../models/gamification';

const challenge = (): GamificationDetail => ({
  publicId:'challenge',companyPublicId:'company',title:'Reto de prueba',description:'Ventas',imageUrl:'https://example.com/cover.webp',
  startAt:'2026-12-01',endAt:'2027-01-15',goal:'1000',goalUnit:'€',rankingUnit:'pts',valuePrecision:0,maxLiveRanking:5,
  status:'active',outcome:'pending',createdAt:'',updatedAt:'',rules:[],blockOneCards:[],blockTwoCards:[],rankingFieldHeaders:['Zona'],
  prizes:[1,2,3].map(position=>({publicId:'prize'+position,name:'Premio',kind:'position',rankingPosition:position,pictureUrl:null,sortOrder:position,estimatedValue:null,createdAt:'',updatedAt:''})),
  ranking:Array.from({length:7},(_,i)=>({participantCode:'p-'+i,fullName:i===5?'Marta Ruiz':'Persona '+i,pictureUrl:null,position:i+1,score:String(700-i*50),createdAt:'',updatedAt:'',customFields:{Zona:i%2?'Sur':'Norte'}})),
  challengeInfo:{pointsName:'Ludu Points',simulatorExample:{ventas:6},dataIssueInstructions:'Avisa a tu responsable.',streak:{length:3,points:8},metrics:[{key:'ventas',label:'Ventas'}],rules:[{metric:'ventas',label:'Ventas',rate:10,multiplier:null}],minimums:[],tieBreakers:['ventas'],missions:[],badges:[],showTeams:false,showDuels:false,tvInterval:9,tvLimit:10,updateDays:[1,3,5],projection:null},
});

async function render(view:string) {
  TestBed.configureTestingModule({providers:[
    provideRouter([]),
    {provide:ActivatedRoute,useValue:{paramMap:of(convertToParamMap({})),queryParamMap:of(convertToParamMap({view})),snapshot:{data:{section:view}}}},
    {provide:AuthService,useValue:{company:signal(null)}},
    {provide:GamificationApiService,useValue:{}},
    {provide:ChallengeDataService,useValue:{}},
    {provide:GamificationStore,useValue:{feedback:signal(''),gamifications:signal([]),selectedGamification:signal(null)}},
  ]});
  const fixture=TestBed.createComponent(ChallengePortal);
  fixture.componentRef.setInput('previewCompany',{public_id:'company',name:'QA'});
  fixture.componentRef.setInput('previewChallenge',challenge());
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

describe('portal requirements regressions',()=>{
  it('orders ongoing mission weeks before scheduled and finished weeks',async()=>{
    const fixture=await render('misiones'),data=challenge();
    const mission={id:'active',title:'En curso',description:'Objetivo',kind:'all' as const,metric:'ventas',threshold:5,reward:20,featured:true,start:'2000-01-01',end:'2090-01-01'};
    data.challengeInfo!.missions=[{...mission,id:'past',start:'1999-01-01',end:'1999-02-01'}, {...mission,id:'future',start:'2091-01-01',end:'2091-02-01'},mission];
    fixture.componentRef.setInput('previewChallenge',data);fixture.detectChanges();
    expect(fixture.componentInstance.missionWeeks().flatMap(week=>week.missions.map(m=>m.id))).toEqual(['active','future','past']);
  });
  it('falls back to Inicio for an unknown preview and formats profile measurements in Spanish',async()=>{
    const fixture=await render('reglas');
    expect(fixture.componentInstance.section).toBe('inicio');
    expect(fixture.nativeElement.textContent).toContain('Meta del equipo');
    expect(fixture.componentInstance.formatField('Satisfacción','4.2')).toBe('4,2');
    expect(fixture.componentInstance.formatField('Importe vendido','1900')).toMatch(/1\.900,00.*€/);
  });
  it('renders a cover without interrupting the home content',async()=>{
    const fixture=await render('inicio');
    expect(fixture.nativeElement.querySelector('.challenge-cover img')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('.podium-place')).toHaveLength(3);
    expect(fixture.nativeElement.textContent).toContain('Meta del equipo');
  });
  it('highlights a search while preserving the general ranking and its prize cut',async()=>{
    const fixture=await render('ranking');
    fixture.componentInstance.search.set('Marta');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr:not(.prize-cut)')).toHaveLength(7);
    expect(fixture.nativeElement.querySelectorAll('tbody tr.hit')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.prize-cut').previousElementSibling.textContent).toContain('Persona 2');
    fixture.componentInstance.selectedZone.set('Sur');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.prize-cut')).toBeNull();
    expect(fixture.componentInstance.historyQuery('past','p-1')).toMatchObject({gamification:'past',view:'ficha',participant:'p-1',company:'company'});
  });
  it('renders the configured simulator example and accessible ranking markup',async()=>{
    const fixture=await render('reto');
    expect(fixture.nativeElement.querySelector('input[type=number]').value).toBe('6');
    expect(fixture.nativeElement.textContent).toContain('60 pts');
    const results=await axe.run(fixture.nativeElement,{rules:{'color-contrast':{enabled:false}}});
    expect(results.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  });
});
