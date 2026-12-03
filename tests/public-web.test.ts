import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabasePool } from '@torneos/db';
import { registerPublicWebRoutes } from '../apps/api/src/public-web.ts';

test('SEO entrega solo torneos públicos, HTML de cada URL y acceso no indexable', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'torneos-seo-'));
  const organizationId='11111111-1111-4111-8111-111111111111', tournamentId='22222222-2222-4222-8222-222222222222';
  const visible = {organization_id:organizationId,organization_name:'Federación de Prueba',public_slug:'federacion-prueba',has_logo:true,tournament_id:tournamentId,tournament_name:'Copa Pública',has_emblem:true,official:true,preview:false,position:false,announced_categories:[] as string[]};
  const pool = {query:async(query:string)=>{assert.match(query,/rule_versions r/);assert.match(query,/fixture_position_publications p/);return {rows:[visible]};}} as unknown as DatabasePool;
  const app = Fastify();
  try {
    await mkdir(join(directory,'assets'));
    await writeFile(join(directory,'index.html'),'<html><head><meta name="description" content="genérica"><title>Genérico</title></head><body><div id="app"></div><script src="/assets/app.js"></script></body></html>');
    await writeFile(join(directory,'assets','app.js'),'console.log("ok")');
    await writeFile(join(directory,'assets','app-aB12_cD3.js'),'console.log("versión")');
    registerPublicWebRoutes(app,pool,'https://torneos.example',directory);
    const root=await app.inject('/');assert.equal(root.statusCode,200);assert.match(root.body,/Federación de Prueba/);
    const shell=await app.inject('/index.html');assert.equal(shell.statusCode,200);assert.match(shell.body,/rel="canonical" href="https:\/\/torneos.example\/"/);
    const page=await app.inject('/federacion-prueba/'+tournamentId);assert.equal(page.statusCode,200);assert.match(page.body,/<title>Copa Pública · Federación de Prueba<\/title>/);assert.match(page.body,/rel="canonical" href="https:\/\/torneos.example\/federacion-prueba\//);assert.match(page.body,/og:image/);assert.doesNotMatch(page.body,/content="genérica"/);
    assert.match(page.body,/data-public-fixture="1"/);
    assert.match(page.body,/data-public-draws="0"/);
    visible.position=true;
    const withDraw=await app.inject('/federacion-prueba/'+tournamentId);
    assert.doesNotMatch(withDraw.body,/data-public-draws="0"/);
    assert.match(withDraw.body,/data-public-position="1"/);
    visible.position=false;
    visible.official=false;
    const partial=await app.inject('/federacion-prueba/'+tournamentId);assert.equal(partial.statusCode,200);assert.match(partial.body,/og:image/);
    visible.preview=true;
    visible.announced_categories.push('33333333-3333-4333-8333-333333333333');
    const presentation=await app.inject('/federacion-prueba/'+tournamentId);assert.equal(presentation.statusCode,200);assert.match(presentation.body,/equipos y la información publicada/);
    assert.doesNotMatch(presentation.body,/data-public-fixture/);
    assert.match(presentation.body,/data-public-announced-categories="33333333-3333-4333-8333-333333333333"/);
    const sitemap=await app.inject('/sitemap.xml');assert.equal(sitemap.statusCode,200);assert.match(sitemap.body,/federacion-prueba\/22222222/);assert.doesNotMatch(sitemap.body,/borrador/);
    const robots=await app.inject('/robots.txt');assert.match(robots.body,/Disallow: \/acceso/);assert.match(robots.body,/Allow: \/api\/v1\/public\//);
    const login=await app.inject('/acceso');assert.equal(login.statusCode,200);assert.match(login.body,/noindex,nofollow/);
    const panel=await app.inject('/panel/torneo/22222222-2222-4222-8222-222222222222/estadisticas');assert.equal(panel.statusCode,200);assert.match(panel.body,/noindex,nofollow/);
    assert.doesNotMatch(root.body,/googletagmanager/);
    const unknown=await app.inject('/borrador');assert.equal(unknown.statusCode,404);assert.match(unknown.body,/noindex,nofollow/);
    const asset=await app.inject('/assets/app.js');assert.equal(asset.statusCode,200);assert.match(String(asset.headers['content-type']||''),/javascript/);
    const versioned=await app.inject('/assets/app-aB12_cD3.js');assert.equal(versioned.statusCode,200);assert.equal(versioned.headers['cache-control'],'public, max-age=31536000, immutable');
    assert.notEqual(asset.headers['cache-control'],versioned.headers['cache-control']);
  } finally {await app.close();await rm(directory,{recursive:true,force:true});}
});

test('Analytics requiere ID válido y solo se inserta en páginas públicas', async () => {
  const directory=await mkdtemp(join(tmpdir(),'torneos-ga-'));
  const pool={query:async()=>({rows:[]})} as unknown as DatabasePool;
  const app=Fastify();
  try {
    await writeFile(join(directory,'index.html'),'<html><head><title>Inicio</title></head><body><div id="app"></div></body></html>');
    registerPublicWebRoutes(app,pool,'https://torneos.example',directory,'G-TEST1234');
    const publicPage=await app.inject('/');
    assert.match(publicPage.body,/gtag\/js\?id=G-TEST1234/);
    assert.match(publicPage.body,/\/analytics.js/);
    assert.doesNotMatch((await app.inject('/acceso')).body,/gtag\/js/);
  } finally {await app.close();await rm(directory,{recursive:true,force:true});}
});

test('alias de torneo abre directo, conserva SEO y entrega partidos publicados antes del JavaScript', async () => {
  const directory=await mkdtemp(join(tmpdir(),'torneos-alias-'));
  const tournamentId='33333333-3333-4333-8333-333333333333';
  const page={organization_id:'11111111-1111-4111-8111-111111111111',organization_name:'Federación Caacupeña',public_slug:'federacion-larga',has_logo:true,tournament_id:tournamentId,tournament_name:'Copa Caacupé',tournament_slug:'fcfs-copacaacupe',has_emblem:true,official:false,preview:false,position:true};
  const snapshot={
    slots:[{slot_code:'A1',team_name:'Local & Club'},{slot_code:'B1',team_name:'<Visitante>'}],
    games:Array.from({length:6},(_,i)=>({code:`G${i+1}`,stage:'groups',jornada_no:i+1,planned_date:'2026-12-03',home_ref:'A1',away_ref:'B1'})),
  };
  const pool={query:async(sql:string,scope?:string[])=>{
    if(sql.startsWith('SELECT p.snapshot')){
      assert.deepEqual(scope,[page.organization_id,tournamentId]);
      return {rows:[{snapshot}]};
    }
    return {rows:[page]};
  }} as unknown as DatabasePool;
  const app=Fastify();
  try{
    await writeFile(join(directory,'index.html'),'<html><head><title>Inicio</title></head><body><div id="app"></div></body></html>');
    await mkdir(join(directory,'.vite'));
    await writeFile(join(directory,'.vite','manifest.json'),JSON.stringify({
      '../../packages/ui/src/styles.css':{file:'assets/styles-ready.css'},
      'src/public-entry.ts':{file:'assets/public-entry.js',css:['assets/public-entry.css']},
      'src/PublicPositionPortal.vue':{file:'assets/PublicPositionPortal-ready.js',imports:['src/public-entry.ts'],css:['assets/position.css','assets/public-entry.css']},
      'src/FanPortal.vue':{file:'assets/FanPortal.js',css:['assets/fan-portal.css']},
      'src/PublicTeamRoster.vue':{file:'assets/PublicTeamRoster.js',css:['assets/roster.css']},
      'src/panel-entry.ts':{file:'assets/panel-entry.js',css:['assets/panel-entry.css']},
    }));
    await writeFile(join(directory,'public-opening.css'),'.public-open { color: #10252b; }');
    registerPublicWebRoutes(app,pool,'https://torneos.example',directory);
    const direct=await app.inject('/fcfs-copacaacupe');
    assert.equal(direct.statusCode,200);
    assert.match(direct.body,/<title>Copa Caacupé · Federación Caacupeña<\/title>/);
    assert.match(direct.body,/data-public-tournament-id="33333333-3333-4333-8333-333333333333"/);
    assert.match(direct.body,/rel="canonical" href="https:\/\/torneos.example\/fcfs-copacaacupe"/);
    assert.match(direct.body,/og:image/);
    assert.match(direct.body,/<main id="public-opening"/);
    assert.match(direct.body,/<style id="public-opening-style">\.public-open/);
    assert.match(direct.body,/<link rel="preload" as="style" crossorigin href="\/assets\/styles-ready\.css">/);
    assert.match(direct.body,/<link rel="preload" as="style" crossorigin href="\/assets\/position\.css">/);
    assert.equal(direct.body.match(/\/assets\/public-entry\.css/g)?.length,1);
    assert.doesNotMatch(direct.body,/\/assets\/(?:fan-portal|roster|panel-entry)\.css/);
    assert.doesNotMatch(direct.body,/<link rel="stylesheet"/);
    assert.match(direct.body,/Local &amp; Club – &lt;Visitante&gt;/);
    assert.match(direct.body,/href="\/fcfs-copacaacupe\?partido=G1"/);
    assert.match(direct.body,/datetime="2026-12-03">03\/12\/2026/);
    assert.equal([...direct.body.matchAll(/data-opening-row/g)].length,4);
    assert.doesNotMatch(direct.body,/partido=G5/);
    assert.match(direct.body,/rel="modulepreload" crossorigin href="\/assets\/PublicPositionPortal-ready.js"/);
    assert.doesNotMatch(direct.body,/panel-entry\.js/);
    const panel=await app.inject('/panel');
    assert.doesNotMatch(panel.body,/public-opening|public-entry\.js/);
    assert.match(panel.body,/<link rel="stylesheet" crossorigin href="\/assets\/styles-ready\.css">/);
    const offlineEntrance=await app.inject('/index.html');
    assert.doesNotMatch(offlineEntrance.body,/id="public-opening(?:-style)?"/);
    assert.match(offlineEntrance.body,/<link rel="stylesheet" crossorigin href="\/assets\/styles-ready\.css">/);
    assert.doesNotMatch((await app.inject('/fcfs-copacaacupe?partido=G1')).body,/id="public-opening"/);
    const classification=await app.inject('/fcfs-copacaacupe?vista=clasificacion&origen=mensaje');
    assert.equal(classification.statusCode,200);
    assert.match(classification.body,/<title>Clasificación · Copa Caacupé<\/title>/);
    assert.match(classification.body,/tabla de posiciones y los cruces de clasificación de Copa Caacupé/);
    assert.match(classification.body,/rel="canonical" href="https:\/\/torneos.example\/fcfs-copacaacupe\?vista=clasificacion"/);
    assert.doesNotMatch(classification.body,/origen=mensaje/);
    assert.match(classification.body,/href="https:\/\/torneos.example\/fcfs-copacaacupe\?vista=equipos"/);
    assert.match(classification.body,/data-public-tournament-id="33333333-3333-4333-8333-333333333333"/);
    assert.doesNotMatch(classification.body,/id="public-opening"/);
    for(const oldPath of ['/federacion-larga',`/federacion-larga/${tournamentId}`]){
      const old=await app.inject(oldPath);assert.equal(old.statusCode,308);assert.equal(old.headers.location,'https://torneos.example/fcfs-copacaacupe');
    }
    const scopedRedirect=await app.inject(`/federacion-larga/${tournamentId}?vista=equipos`);
    assert.equal(scopedRedirect.headers.location,'https://torneos.example/fcfs-copacaacupe?vista=equipos');
    const root=await app.inject('/');assert.match(root.body,/href="\/fcfs-copacaacupe"/);
    assert.match(root.body,/<style id="public-opening-style">/);
    assert.match(root.body,/href="\/assets\/public-entry\.css"/);
    assert.doesNotMatch(root.body,/\/assets\/(?:position|fan-portal|roster)\.css/);
    assert.doesNotMatch(root.body,/<link rel="stylesheet"/);
    const sitemap=await app.inject('/sitemap.xml');assert.match(sitemap.body,/fcfs-copacaacupe/);assert.doesNotMatch(sitemap.body,/federacion-larga/);
    assert.match(sitemap.body,/fcfs-copacaacupe\?vista=clasificacion/);
    page.preview=true;
    page.position=false;
    const onlyTeams=await app.inject('/sitemap.xml');
    assert.match(onlyTeams.body,/fcfs-copacaacupe\?vista=equipos/);
    assert.doesNotMatch(onlyTeams.body,/vista=clasificacion/);
    await rm(join(directory,'public-opening.css'));
    const regularStyles=await app.inject('/fcfs-copacaacupe');
    assert.match(regularStyles.body,/<link rel="stylesheet" crossorigin href="\/assets\/styles-ready\.css">/);
    assert.match(regularStyles.body,/<link rel="preload" as="style" crossorigin href="\/assets\/fan-portal\.css">/);
    assert.doesNotMatch(regularStyles.body,/\/assets\/(?:position|roster|panel-entry)\.css/);
  }finally{await app.close();await rm(directory,{recursive:true,force:true});}
});
