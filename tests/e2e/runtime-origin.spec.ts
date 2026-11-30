import { expect, type Page, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', actionTimeout: 15_000 });

async function ready(page: Page): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByTestId('runtime-status')).toContainText(/Python .* ready/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
}

async function seedCanary(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('pyturbo');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction('workspace', 'readwrite');
          transaction
            .objectStore('workspace')
            .put(
              { name: 'PRIVATE-SCOPE.PY', content: '# synthetic private marker\n', updatedAt: 1 },
              'file:PRIVATE-SCOPE.PY',
            );
          transaction
            .objectStore('workspace')
            .put(
              { name: 'AAA-OTHER.PY', content: '# synthetic unrelated file\n', updatedAt: 1 },
              'file:AAA-OTHER.PY',
            );
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
  );
}

test('does not supply an unrelated saved file to an ordinary program', async ({ page }) => {
  await ready(page);
  await seedCanary(page);
  await page.reload();
  await expect(page.getByTestId('runtime-status')).toContainText(/Python .* ready/, {
    timeout: 120_000,
  });
  await page
    .getByRole('navigation', { name: 'Main menu', exact: true })
    .getByRole('button', { name: 'New', exact: true })
    .press('Enter');
  await page
    .getByTestId('editor')
    .fill('import os\nprint("PRIVATE_VISIBLE", os.path.exists("PRIVATE-SCOPE.PY"))\n');
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('Program finished');
  await expect(page.getByRole('log', { name: 'Program output' })).toContainText(
    'PRIVATE_VISIBLE False',
  );
});

test('cannot read editor-origin IndexedDB from executed Python', async ({ page }) => {
  await ready(page);
  // Seed after the UI loaded its files, independently of the supplied file map.
  await seedCanary(page);
  const observations: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('ORIGIN_CHECK:')) observations.push(message.text());
  });
  await page.getByTestId('editor').fill(`import js
from pyodide.ffi import create_proxy
request = js.indexedDB.open("pyturbo")
def opened(event):
    database = request.result
    if not database.objectStoreNames.contains("workspace"):
        js.console.log("ORIGIN_CHECK:NO_UI_STORAGE")
        database.close()
        return
    read = database.transaction("workspace", "readonly").objectStore("workspace").get("file:PRIVATE-SCOPE.PY")
    def completed(event):
        js.console.log("ORIGIN_CHECK:" + ("UI_MARKER_VISIBLE" if read.result else "NO_UI_STORAGE"))
        database.close()
    read.onsuccess = create_proxy(completed)
request.onsuccess = create_proxy(opened)
print("Storage check scheduled")
`);
  await page.keyboard.press('Control+F9');
  await expect
    .poll(() => observations, { timeout: 15_000 })
    .toEqual(['ORIGIN_CHECK:NO_UI_STORAGE']);
});

test('includes a saved file only after an explicit project choice', async ({ page }) => {
  await ready(page);
  await seedCanary(page);
  await page.reload();
  await expect(page.getByTestId('runtime-status')).toContainText(/Python .* ready/, {
    timeout: 120_000,
  });
  const commands = page.getByRole('navigation', { name: 'Main menu', exact: true });
  await commands.getByRole('button', { name: 'Add item…', exact: true }).press('Enter');
  const include = page.getByRole('dialog', { name: 'Add Project Item', exact: true });
  await expect(include).toBeAttached();
  await include
    .getByRole('listbox', { name: 'Files', exact: true })
    .selectOption({ label: 'PRIVATE-SCOPE.PY' });
  await include.getByRole('button', { name: 'Add', exact: true }).press('Enter');
  await commands.getByRole('button', { name: 'New', exact: true }).press('Enter');
  await page
    .getByTestId('editor')
    .fill(
      'import os\nprint("INCLUDED_VISIBLE", os.path.exists("PRIVATE-SCOPE.PY"), os.path.exists("AAA-OTHER.PY"))\n',
    );
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('Program finished');
  await expect(page.getByRole('log', { name: 'Program output' })).toContainText(
    'INCLUDED_VISIBLE True False',
  );
});

test('rejects a Python request for an editor URL and recovers without losing source', async ({
  page,
}) => {
  await ready(page);
  const source = `import js
from pyodide.ffi import to_js
js.postMessage(to_js({"type": "asset-request", "id": 24, "epoch": 1, "url": "${test.info().project.use.baseURL}synthetic-private-probe", "integrity": ""}, dict_converter=js.Object.fromEntries))
`;
  let requested = false;
  page.on('request', (request) => {
    if (request.url().includes('synthetic-private-probe')) requested = true;
  });
  await page.getByTestId('editor').fill(source);
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('invalid runtime event');
  expect(requested).toBe(false);
  await expect(page.getByTestId('editor')).toHaveValue(source);
  await page.getByTestId('editor').fill('print("Recovered after rejected request")\n');
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('Program finished', {
    timeout: 120_000,
  });
  await expect(page.getByRole('log', { name: 'Program output' })).toContainText(
    'Recovered after rejected request',
  );
});

test('removing a member clears imported modules from the next interpreter scope', async ({
  page,
}) => {
  await ready(page);
  await page.getByLabel('Upload project files', { exact: true }).setInputFiles({
    name: 'old_scope_helper.py',
    mimeType: 'text/x-python',
    buffer: Buffer.from('VALUE = "old scope"\n'),
  });
  const commands = page.getByRole('navigation', { name: 'Main menu', exact: true });
  await commands.getByRole('button', { name: 'Add item…', exact: true }).press('Enter');
  const include = page.getByRole('dialog', { name: 'Add Project Item', exact: true });
  await include.getByRole('textbox', { name: 'Name', exact: true }).fill('old_scope_helper.py');
  await include.getByRole('button', { name: 'Add', exact: true }).press('Enter');
  await commands.getByRole('button', { name: 'New', exact: true }).press('Enter');
  await page.getByTestId('editor').fill('import old_scope_helper\nprint(old_scope_helper.VALUE)\n');
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('Program finished');
  await expect(page.getByRole('log', { name: 'Program output' })).toContainText('old scope');
  await commands.getByRole('button', { name: 'Delete item', exact: true }).press('Enter');
  const remove = page.getByRole('dialog', { name: 'Delete Project Item', exact: true });
  await remove.getByRole('textbox', { name: 'Name', exact: true }).fill('old_scope_helper.py');
  await remove.getByRole('button', { name: 'Delete', exact: true }).press('Enter');
  await page
    .getByTestId('editor')
    .fill(
      'import sys, os\nprint("STALE_MEMBER", "old_scope_helper" in sys.modules, os.path.exists("old_scope_helper.py"))\n',
    );
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('Program finished');
  await expect(page.getByRole('log', { name: 'Program output' })).toContainText(
    'STALE_MEMBER False False',
  );
});

test('clears project membership when closing a project while keeping saved files', async ({
  page,
}) => {
  await ready(page);
  await seedCanary(page);
  await page.reload();
  await expect(page.getByTestId('runtime-status')).toContainText(/Python .* ready/, {
    timeout: 120_000,
  });
  const commands = page.getByRole('navigation', { name: 'Main menu', exact: true });
  await commands.getByRole('button', { name: 'Add item…', exact: true }).press('Enter');
  const include = page.getByRole('dialog', { name: 'Add Project Item', exact: true });
  await include.getByRole('textbox', { name: 'Name', exact: true }).fill('PRIVATE-SCOPE.PY');
  await include.getByRole('button', { name: 'Add', exact: true }).press('Enter');
  await commands.getByRole('button', { name: 'Close project', exact: true }).press('Enter');
  await commands.getByRole('button', { name: 'New', exact: true }).press('Enter');
  await page
    .getByTestId('editor')
    .fill('import os\nprint("OLD_PROJECT_VISIBLE", os.path.exists("PRIVATE-SCOPE.PY"))\n');
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('Program finished', {
    timeout: 120_000,
  });
  await expect(page.getByRole('log', { name: 'Program output' })).toContainText(
    'OLD_PROJECT_VISIBLE False',
  );
  await page.keyboard.press('F3');
  const open = page.getByRole('dialog', { name: 'Open a File', exact: true });
  await open.getByRole('textbox', { name: 'Name', exact: true }).fill('PRIVATE-SCOPE.PY');
  await open.getByRole('button', { name: 'OK', exact: true }).press('Enter');
  await expect(page.getByTestId('editor')).toHaveValue('# synthetic private marker\n');
});

test('removes project membership without deleting the saved source or open edits', async ({
  page,
}) => {
  await ready(page);
  await seedCanary(page);
  await page.reload();
  await expect(page.getByTestId('runtime-status')).toContainText(/Python .* ready/, {
    timeout: 120_000,
  });
  const commands = page.getByRole('navigation', { name: 'Main menu', exact: true });
  await commands.getByRole('button', { name: 'Add item…', exact: true }).press('Enter');
  const include = page.getByRole('dialog', { name: 'Add Project Item', exact: true });
  await include.getByRole('textbox', { name: 'Name', exact: true }).fill('PRIVATE-SCOPE.PY');
  await include.getByRole('button', { name: 'Add', exact: true }).press('Enter');
  const source = 'import os\nprint("REMOVED_MEMBER_VISIBLE", os.path.exists("PRIVATE-SCOPE.PY"))\n';
  await page.getByTestId('editor').fill(source);
  await commands.getByRole('button', { name: 'Delete item', exact: true }).press('Enter');
  const remove = page.getByRole('dialog', { name: 'Delete Project Item', exact: true });
  await remove.getByRole('textbox', { name: 'Name', exact: true }).fill('PRIVATE-SCOPE.PY');
  await remove.getByRole('button', { name: 'Delete', exact: true }).press('Enter');
  await expect(page.getByTestId('editor')).toHaveValue(source);
  await page.keyboard.press('Control+F9');
  await expect(page.getByTestId('runtime-status')).toContainText('Program finished');
  await expect(page.getByRole('log', { name: 'Program output' })).toContainText(
    'REMOVED_MEMBER_VISIBLE False',
  );
  await page.keyboard.press('F3');
  const open = page.getByRole('dialog', { name: 'Open a File', exact: true });
  await open.getByRole('textbox', { name: 'Name', exact: true }).fill('PRIVATE-SCOPE.PY');
  await open.getByRole('button', { name: 'OK', exact: true }).press('Enter');
  await expect(page.getByTestId('editor')).toHaveValue('# synthetic private marker\n');
});
