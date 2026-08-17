import { NestFactory } from '@nestjs/core';
import { AppModule } from './src/app.module';
import { AdvisorySearchService } from './src/chat/advisory-search.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const searchService = app.get(AdvisorySearchService);
  console.log('--- Testing Advisory Search ---');
  await searchService.search('wheat کی disease rust', 3);
  await app.close();
}
bootstrap().catch(console.error);
