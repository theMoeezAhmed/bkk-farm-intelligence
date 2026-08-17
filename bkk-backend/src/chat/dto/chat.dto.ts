import { IsString, IsNotEmpty, IsEnum, IsOptional, IsUUID } from 'class-validator'

export class CreateMessageDto {
  @IsString()
  @IsNotEmpty()
  message: string

  @IsString()
  @IsNotEmpty()
  sessionId: string

  @IsEnum(['en', 'ur', 'roman-ur'])
  @IsOptional()
  locale?: string

  @IsOptional()
  @IsUUID()
  userId?: string
}
