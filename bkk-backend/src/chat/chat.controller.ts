import {
  Controller, Post, Get, Delete, Body, Param,
  UsePipes, ValidationPipe, HttpCode, HttpStatus,
  Request, UseGuards, UseInterceptors, UploadedFile, Res
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ChatService } from './chat.service'
import { TranscriptionService } from './transcription.service'
import { CreateMessageDto } from './dto/chat.dto'
import { AuthGuard } from '@nestjs/passport'

@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly transcriptionService: TranscriptionService,
  ) {}

  @Post('transcribe')
  @UseInterceptors(FileInterceptor('audio', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async transcribeAudio(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new Error('No audio file provided')
    }
    return this.transcriptionService.transcribeAudio(file.buffer, file.originalname)
  }

  @Post('message')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ whitelist: true }))
  async sendMessage(@Body() dto: CreateMessageDto) {
    return this.chatService.handleMessage(dto)
  }

  @Get('session/:id')
  async getSession(@Param('id') id: string) {
    return this.chatService.getSession(id)
  }

  // Optional JWT — authenticated users get their sessions only,
  // unauthenticated requests get nothing (empty array).
  // This replaces the old "return all sessions" behavior which
  // was leaking sessions across users.
  @Get('sessions')
  @UseGuards(AuthGuard('jwt'))
  async getAllSessions(@Request() req: any) {
    const userId = req.user?.sub
    if (!userId) return []
    return this.chatService.getUserSessions(userId)
  }

  @Delete('session/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteSession(@Param('id') id: string) {
    return this.chatService.deleteSession(id)
  }
}
