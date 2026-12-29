import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as sdk from '../src';

// The compiled test runs from .test-build/tests, two folders below the repository root.
const repositoryRoot = path.join(__dirname, '..', '..');
const listSearchMention = /getListBySearchQuery|search\/list/i;

/**
 * Lists every name a caller can reach on an exported value: the value's own names, and a class's methods.
 */
function reachableNames(exportedValue: unknown): string[] {
    if (typeof exportedValue !== 'function') {
        return Object.getOwnPropertyNames(Object(exportedValue));
    }
    return [...Object.getOwnPropertyNames(exportedValue), ...Object.getOwnPropertyNames(exportedValue.prototype ?? {})];
}

describe('the list search is gone from the package', () => {
    test('SosApi has no getListBySearchQuery, and keeps its other searches', () => {
        const sosApi = new sdk.SosApi('invented-test-api-key');

        assert.equal('getListBySearchQuery' in sosApi, false);
        assert.equal(typeof sosApi.getBusinessDetails, 'function');
        assert.equal(typeof sosApi.getBusinessDetailsBySosId, 'function');
        assert.equal(typeof sosApi.getDetailsByPersonName, 'function');
        assert.equal(typeof sosApi.searchAllStatesByBusinessName, 'function');
    });

    test('no export of the package is, or carries, getListBySearchQuery', () => {
        const exportedEntries = Object.entries(sdk);
        assert.ok(exportedEntries.length > 0, 'the package exports nothing');

        for (const [exportName, exportedValue] of exportedEntries) {
            assert.notEqual(exportName, 'getListBySearchQuery');
            assert.equal(reachableNames(exportedValue).includes('getListBySearchQuery'), false, `${exportName} carries getListBySearchQuery`);
        }
    });

    test('neither the README nor any source file names the method or the /search/list endpoint', () => {
        const sourceFiles = readdirSync(path.join(repositoryRoot, 'src'), { recursive: true, encoding: 'utf8' })
            .filter((fileName) => fileName.endsWith('.ts'))
            .map((fileName) => path.join('src', fileName));
        assert.ok(sourceFiles.includes(path.join('src', 'sosApi.ts')), 'src/sosApi.ts was not read');

        for (const fileName of ['readme.md', ...sourceFiles]) {
            const fileText = readFileSync(path.join(repositoryRoot, fileName), 'utf8');
            assert.equal(listSearchMention.test(fileText), false, `${fileName} mentions the list search`);
        }
    });
});
