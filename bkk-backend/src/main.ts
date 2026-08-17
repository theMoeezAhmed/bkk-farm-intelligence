import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { ValidationPipe } from '@nestjs/common'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)

  // Enable CORS so the Next.js frontend can talk to this backend
  app.enableCors({
    origin: 'http://localhost:3000',
    methods: ['GET', 'POST', 'DELETE'],
    credentials: true,
  })

  // Global validation pipe
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }))

  // All routes prefixed with /api
  app.setGlobalPrefix('api')

  await app.listen(3001)
  console.log('BKK Backend running on http://localhost:3001')
}

bootstrap()
