import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ESLint} from 'eslint';
test('production lint rejects SDK, reversed dependencies and direct UI storage',async()=>{
 const lint=new ESLint();
 for(const [file,code] of [['src/domain/probe.ts','import React from "react"; export const value=React;'],['src/application/probe.ts','export * from "../infrastructure/auth";'],['src/presentation/probe.ts','export const value=localStorage.getItem("x");'],['src/shared/probe.ts','export * from "../domain/domain";']]){
  const [r]=await lint.lintText(code,{filePath:file});assert(r.messages.some(m=>m.ruleId==='architecture/boundaries'),file);
 }
 const [allowed]=await lint.lintText('export type {Repository} from "../application/ports";',{filePath:'src/infrastructure/probe.ts'});assert(!allowed.messages.some(m=>m.ruleId==='architecture/boundaries'));
});
