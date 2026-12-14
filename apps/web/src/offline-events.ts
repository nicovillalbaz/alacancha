import type { MatchEventInput } from '@torneos/shared';

type QueuedMatchChange = {id:string;userId:string;organizationId:string;matchId:string;createdAt:number};
export type QueuedMatchEvent = QueuedMatchChange & (
  {voidEventId?:undefined;payload:MatchEventInput} | {voidEventId:string;payload:{clientEventId:string;reason:string}}
);
const databaseName='torneos-match-events-v1';
function openQueue():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const request=indexedDB.open(databaseName,1);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('events'))db.createObjectStore('events',{keyPath:'id'});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function operation<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore,done:(value:T)=>void,fail:(cause:unknown)=>void)=>void):Promise<T>{const db=await openQueue();return new Promise((resolve,reject)=>{const tx=db.transaction('events',mode),store=tx.objectStore('events');let result:T;run(store,value=>{result=value;},reject);tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=()=>{db.close();reject(tx.error);};});}
export async function queueMatchEvent(event:QueuedMatchEvent){return operation<void>('readwrite',(store)=>{store.put(event);});}
export async function queuedMatchEvents(userId:string,organizationId:string,matchId:string){const all=await operation<QueuedMatchEvent[]>('readonly',(store,done,fail)=>{const request=store.getAll();request.onsuccess=()=>done(request.result as QueuedMatchEvent[]);request.onerror=()=>fail(request.error);});return all.filter(event=>event.userId===userId&&event.organizationId===organizationId&&event.matchId===matchId).sort((a,b)=>a.createdAt-b.createdAt);}
export async function removeQueuedMatchEvent(id:string){return operation<void>('readwrite',(store)=>{store.delete(id);});}
