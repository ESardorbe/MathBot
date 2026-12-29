import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';
import { Request } from 'express';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** REST yo'llari faqat admin uchun: javoblarda to'g'ri javoblar ham bor. ADMIN_API_KEY berilmasa, hammasi yopiq. */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.configService.get<string>('ADMIN_API_KEY');
    const given = context.switchToHttp().getRequest<Request>().header('x-api-key');
    return !!expected && !!given && timingSafeEqual(digest(given), digest(expected));
  }
}
