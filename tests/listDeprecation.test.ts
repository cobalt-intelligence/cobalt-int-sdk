import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import axios, { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { SosApi } from '../src';

// The compiled test runs from .test-build/tests, two folders below the repository root.
const repositoryRoot = path.join(__dirname, '..', '..');
const inventedApiKey = 'invented-test-api-key';
const cannedListAnswer = { status: 'Complete', results: [{ title: 'Example Harbor Supply LLC', sosId: '000000000' }] };

/**
 * Reads a file of this repository as text.
 */
function readRepositoryFile(...pathParts: string[]): string {
    return readFileSync(path.join(repositoryRoot, ...pathParts), 'utf8');
}

/**
 * Finds a method of a class in a parsed source file, or returns undefined when either is missing.
 */
function findClassMethod(sourceFile: ts.SourceFile, className: string, methodName: string): ts.MethodDeclaration | undefined {
    for (const statement of sourceFile.statements) {
        if (!ts.isClassDeclaration(statement) || statement.name?.text !== className) {
            continue;
        }
        for (const member of statement.members) {
            if (ts.isMethodDeclaration(member) && ts.isIdentifier(member.name) && member.name.text === methodName) {
                return member;
            }
        }
    }
    return undefined;
}

describe('the list endpoint is no longer advertised', () => {
    test('the README names neither getListBySearchQuery nor the /search/list endpoint', () => {
        assert.doesNotMatch(readRepositoryFile('readme.md'), /getListBySearchQuery|search\/list/);
    });

    test('the example script the README links to does not call getListBySearchQuery', () => {
        assert.doesNotMatch(readRepositoryFile('src', 'example.ts'), /getListBySearchQuery/);
    });

    test('getListBySearchQuery carries a @deprecated tag that names getBusinessDetails', () => {
        const sourceFile = ts.createSourceFile('sosApi.ts', readRepositoryFile('src', 'sosApi.ts'), ts.ScriptTarget.Latest, true);
        const listMethod = findClassMethod(sourceFile, 'SosApi', 'getListBySearchQuery');
        assert.ok(listMethod, 'SosApi.getListBySearchQuery was not found in src/sosApi.ts');
        const deprecatedTag = ts.getJSDocDeprecatedTag(listMethod);
        assert.ok(deprecatedTag, 'getListBySearchQuery has no @deprecated tag');
        assert.match(ts.getTextOfJSDocComment(deprecatedTag.comment) ?? '', /use getBusinessDetails/);
    });
});

describe('getListBySearchQuery keeps calling the list endpoint', () => {
    const sentRequests: InternalAxiosRequestConfig[] = [];
    let originalAdapter: typeof axios.defaults.adapter;

    /**
     * Stands in for the network: records the request and answers with the canned list answer as JSON text.
     */
    const fakeNetworkAdapter: AxiosAdapter = async (requestConfig) => {
        sentRequests.push(requestConfig);
        const response: AxiosResponse = {
            data: JSON.stringify(cannedListAnswer),
            status: 200,
            statusText: '',
            headers: { 'content-type': 'application/json' },
            config: requestConfig
        };
        return response;
    };

    before(() => {
        originalAdapter = axios.defaults.adapter;
        axios.defaults.adapter = fakeNetworkAdapter;
    });

    after(() => {
        axios.defaults.adapter = originalAdapter;
    });

    test('sends the query, the state, and liveData=false to /v1/search/list and returns the answer', async () => {
        const sosApi = new SosApi(inventedApiKey);

        const answer = await sosApi.getListBySearchQuery('Example Harbor Supply', 'wyoming', false);

        assert.equal(sentRequests.length, 1);
        assert.equal(sentRequests[0].url, 'https://apigateway.cobaltintelligence.com/v1/search/list?searchQuery=Example%20Harbor%20Supply&state=wyoming&liveData=false');
        assert.equal(sentRequests[0].headers['x-api-key'], inventedApiKey);
        assert.deepEqual(answer, cannedListAnswer);
    });
});
