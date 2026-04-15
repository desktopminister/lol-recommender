import { EventEmitter } from 'events';
import axios, { AxiosInstance } from 'axios';
import https from 'https';
import WebSocket from 'ws';
import { LockfileParser, LCUCredentials } from './lockfile';

export interface LCUEvent {
  event: string;
  data: any;
  timestamp: number;
}

export class LCUConnector extends EventEmitter {
  private credentials: LCUCredentials | null = null;
  private httpClient: AxiosInstance | null = null;
  private ws: WebSocket | null = null;
  private lockfileWatcher: (() => void) | null = null;
  private isConnectedFlag: boolean = false;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;

  constructor() {
    super();
  }

  /**
   * LCU 연결
   */
  async connect(): Promise<void> {
    try {
      const lockfileParser = new LockfileParser();
      const credentials = lockfileParser.parse();

      if (!credentials) {
        throw new Error('LOL 클라이언트가 실행 중이 아닙니다.');
      }

      this.credentials = credentials;

      // HTTP 클라이언트 생성 (self-signed 인증서 허용)
      this.httpClient = axios.create({
        baseURL: `https://127.0.0.1:${credentials.port}`,
        auth: {
          username: 'riot',
          password: credentials.password
        },
        httpsAgent: new https.Agent({
          rejectUnauthorized: false
        }),
        timeout: 10000
      });

      // 연결 테스트
      await this.testConnection();

      // WebSocket 연결
      await this.connectWebSocket();

      // lockfile 변경 감시
      this.lockfileWatcher = lockfileParser.watch((exists, newCredentials) => {
        if (!exists) {
          this.emit('disconnected');
          this.disconnect();
        } else if (newCredentials && newCredentials.port !== this.credentials?.port) {
          // 포트 변경 시 재연결
          this.emit('reconnecting');
          this.disconnect();
          this.connect();
        }
      });

      this.isConnectedFlag = true;
      this.reconnectAttempts = 0;
      this.emit('connected', credentials);

    } catch (error) {
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * 연결 테스트
   */
  private async testConnection(): Promise<void> {
    try {
      await this.httpClient!.get('/lol-login/v1/session');
    } catch (error) {
      throw new Error('LCU 연결 테스트 실패');
    }
  }

  /**
   * WebSocket 연결
   */
  private async connectWebSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.credentials) {
        reject(new Error('Credentials not available'));
        return;
      }

      const auth = Buffer.from(`riot:${this.credentials.password}`).toString('base64');
      const wsUrl = `wss://127.0.0.1:${this.credentials.port}/`;

      this.ws = new WebSocket(wsUrl, {
        headers: {
          Authorization: `Basic ${auth}`
        },
        rejectUnauthorized: false
      });

      this.ws.on('open', () => {
        console.log('[LCU] WebSocket connected');
        
        // 이벤트 구독
        this.sendWebSocketMessage({
          event: 'Subscribe',
          data: 'OnJsonApiEvent'
        });
        
        resolve();
      });

      this.ws.on('message', (data: WebSocket.Data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleWebSocketMessage(message);
        } catch (error) {
          console.error('[LCU] WebSocket message parse error:', error);
        }
      });

      this.ws.on('error', (error) => {
        console.error('[LCU] WebSocket error:', error);
        this.emit('error', error);
        reject(error);
      });

      this.ws.on('close', () => {
        console.log('[LCU] WebSocket closed');
        this.isConnectedFlag = false;
        this.emit('disconnected');
        
        // 자동 재연결
        this.attemptReconnect();
      });
    });
  }

  /**
   * WebSocket 메시지 전송
   */
  private sendWebSocketMessage(message: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  /**
   * WebSocket 메시지 처리
   */
  private handleWebSocketMessage(message: any): void {
    // LCU 이벤트 형식: [eventType, eventName, data]
    if (Array.isArray(message) && message.length >= 3) {
      const [, eventName, data] = message;
      this.emit('event', {
        event: eventName,
        data,
        timestamp: Date.now()
      });
    }
  }

  /**
   * 자동 재연결
   */
  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[LCU] Max reconnect attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);

    console.log(`[LCU] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);

    setTimeout(() => {
      this.connect().catch((error) => {
        console.error('[LCU] Reconnect failed:', error);
      });
    }, delay);
  }

  /**
   * LCU HTTP GET 요청
   */
  async get<T = any>(endpoint: string): Promise<T> {
    if (!this.httpClient) {
      throw new Error('LCU not connected');
    }

    try {
      const response = await this.httpClient.get(endpoint);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return null as T;
      }
      throw error;
    }
  }

  /**
   * LCU HTTP POST 요청
   */
  async post<T = any>(endpoint: string, data?: any): Promise<T> {
    if (!this.httpClient) {
      throw new Error('LCU not connected');
    }

    const response = await this.httpClient.post(endpoint, data);
    return response.data;
  }

  /**
   * 연결 해제
   */
  disconnect(): void {
    this.isConnectedFlag = false;

    if (this.lockfileWatcher) {
      this.lockfileWatcher();
      this.lockfileWatcher = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.httpClient = null;
    this.credentials = null;
  }

  /**
   * 연결 상태 확인
   */
  isConnected(): boolean {
    return this.isConnectedFlag && this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * 현재 credentials 반환
   */
  getCredentials(): LCUCredentials | null {
    return this.credentials;
  }
}
