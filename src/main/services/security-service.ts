import { execSync } from 'child_process';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as crypto from 'crypto';
import * as fs from 'fs';
import { app, shell } from 'electron';
import {
  HashVerificationResult,
  SignatureVerificationResult,
  SecurityCheckResult,
} from '../../shared/types';
import { SECURITY } from '../../shared/constants';

const execAsync = promisify(exec);

export class SecurityService {
  /**
   * Check if the current process is running with administrator privileges
   */
  isAdmin(): boolean {
    try {
      execSync('net session', { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Restart the application with administrator privileges
   */
  async restartAsAdmin(): Promise<void> {
    if (process.platform === 'win32') {
      const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
      
      if (isDev) {
        // In development mode, we need to run npm run dev as admin
        // Get the project directory
        const projectPath = process.cwd();
        
        // Use PowerShell to start a new terminal with admin rights and run npm run dev
        const psCommand = `Start-Process powershell -Verb RunAs -ArgumentList '-NoExit', '-Command', 'cd "${projectPath}"; npm run dev'`;
        
        try {
          await execAsync(`powershell -Command "${psCommand}"`);
          app.quit();
        } catch (error) {
          console.error('Failed to restart as admin (dev mode):', error);
          throw new Error('Yönetici olarak yeniden başlatılamadı. Lütfen uygulamayı manuel olarak yönetici olarak çalıştırın.');
        }
      } else {
        // In production mode, restart the packaged app as admin
        const appPath = app.getPath('exe');
        const psCommand = `Start-Process "${appPath}" -Verb RunAs`;
        
        try {
          await execAsync(`powershell -Command "${psCommand}"`);
          app.quit();
        } catch (error) {
          console.error('Failed to restart as admin:', error);
          throw new Error('Yönetici olarak yeniden başlatılamadı');
        }
      }
    }
  }

  /**
   * Calculate SHA256 hash of a file
   */
  async calculateSHA256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);

      stream.on('data', (data) => hash.update(data));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', (error) => reject(error));
    });
  }

  /**
   * Verify file hash against expected value
   */
  async verifyFileHash(filePath: string, expectedHash: string): Promise<HashVerificationResult> {
    try {
      const actualHash = await this.calculateSHA256(filePath);
      return {
        isValid: actualHash.toLowerCase() === expectedHash.toLowerCase(),
        actualHash,
        expectedHash,
      };
    } catch (error) {
      return {
        isValid: false,
        actualHash: '',
        expectedHash,
      };
    }
  }

  /**
   * Verify Authenticode signature of a file using PowerShell
   */
  async verifySignature(filePath: string): Promise<SignatureVerificationResult> {
    try {
      const psCommand = `
        $sig = Get-AuthenticodeSignature "${filePath}"
        @{
          Status = $sig.Status.ToString()
          SignerCertificate = if ($sig.SignerCertificate) { $sig.SignerCertificate.Subject } else { $null }
        } | ConvertTo-Json
      `;

      const { stdout } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand}"`,
        { encoding: 'utf-8' }
      );

      const result = JSON.parse(stdout);

      return {
        isValid: result.Status === 'Valid',
        status: result.Status as SignatureVerificationResult['status'],
        signerCertificate: result.SignerCertificate || undefined,
      };
    } catch (error) {
      return {
        isValid: false,
        status: 'Error',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Perform complete security check on a driver file
   */
  async performSecurityCheck(
    filePath: string,
    expectedHash: string
  ): Promise<SecurityCheckResult> {
    const hashResult = await this.verifyFileHash(filePath, expectedHash);
    const signatureResult = await this.verifySignature(filePath);

    return {
      hashValid: hashResult.isValid,
      signatureValid: signatureResult.isValid,
      isSecure: hashResult.isValid && signatureResult.isValid,
      details: {
        hash: hashResult,
        signature: signatureResult,
      },
    };
  }

  /**
   * Validate download URL for security
   */
  isSecureDownloadUrl(url: string, vendorId?: string): boolean {
    try {
      const urlObj = new URL(url);

      // Must be HTTPS
      if (urlObj.protocol !== SECURITY.requiredProtocol) {
        console.warn(`Insecure protocol: ${urlObj.protocol}`);
        return false;
      }

      // If vendor is specified, check if it's trusted
      if (vendorId && !SECURITY.trustedVendors.includes(vendorId)) {
        console.warn(`Untrusted vendor: ${vendorId}`);
        // Still allow, but log warning
      }

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Verify INF file integrity
   */
  async verifyInfFile(infPath: string): Promise<boolean> {
    try {
      // Check if file exists
      if (!fs.existsSync(infPath)) {
        return false;
      }

      // Check signature of INF file
      const sigResult = await this.verifySignature(infPath);
      
      // For INF files, we might need to check the catalog file instead
      if (!sigResult.isValid) {
        // Try to find associated .cat file
        const catPath = infPath.replace('.inf', '.cat');
        if (fs.existsSync(catPath)) {
          const catSigResult = await this.verifySignature(catPath);
          return catSigResult.isValid;
        }
      }

      return sigResult.isValid || !SECURITY.allowUnsignedDrivers;
    } catch {
      return false;
    }
  }

  /**
   * Get certificate info from a signed file
   */
  async getCertificateInfo(filePath: string): Promise<{
    subject: string;
    issuer: string;
    validFrom: string;
    validTo: string;
  } | null> {
    try {
      const psCommand = `
        $sig = Get-AuthenticodeSignature "${filePath}"
        if ($sig.SignerCertificate) {
          @{
            Subject = $sig.SignerCertificate.Subject
            Issuer = $sig.SignerCertificate.Issuer
            ValidFrom = $sig.SignerCertificate.NotBefore.ToString("o")
            ValidTo = $sig.SignerCertificate.NotAfter.ToString("o")
          } | ConvertTo-Json
        } else {
          "null"
        }
      `;

      const { stdout } = await execAsync(
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand}"`,
        { encoding: 'utf-8' }
      );

      const trimmed = stdout.trim();
      if (trimmed === 'null' || !trimmed) {
        return null;
      }

      const result = JSON.parse(trimmed);
      return {
        subject: result.Subject,
        issuer: result.Issuer,
        validFrom: result.ValidFrom,
        validTo: result.ValidTo,
      };
    } catch {
      return null;
    }
  }
}
