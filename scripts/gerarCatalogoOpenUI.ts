import { openuiLibrary } from '@openuidev/react-ui/genui-lib';
import { writeFile } from 'node:fs/promises';

await writeFile('shared/openui.spec.json', JSON.stringify(openuiLibrary.toSpec(), null, 4) + '\n');
