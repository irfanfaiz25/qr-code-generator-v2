const express = require("express");
const QRCode = require("qrcode");
const { Jimp } = require("jimp");
const axios = require("axios");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use("/storage", express.static("storage")); // Serve static files from storage

// Validation middleware untuk query params
const validateQRParams = (req, res, next) => {
  const { data, width, height, logo } = req.query;

  // Validate required data parameter
  if (!data) {
    return res.status(400).json({
      status: "error",
      message: 'Parameter "data" is required',
    });
  }

  // Validate data length (QR codes have limits)
  if (data.length > 2000) {
    return res.status(400).json({
      status: "error",
      message: "Data too long. Maximum 2000 characters allowed.",
    });
  }

  // Validate dimensions
  if (width) {
    const w = parseInt(width);
    if (isNaN(w) || w < 100 || w > 2000) {
      return res.status(400).json({
        status: "error",
        message: "Width must be between 100 and 2000 pixels",
      });
    }
  }

  if (height) {
    const h = parseInt(height);
    if (isNaN(h) || h < 100 || h > 2000) {
      return res.status(400).json({
        status: "error",
        message: "Height must be between 100 and 2000 pixels",
      });
    }
  }

  // Validate logo URL if provided
  if (logo) {
    try {
      const logoUrl = new URL(logo);
      if (!["http:", "https:"].includes(logoUrl.protocol)) {
        return res.status(400).json({
          status: "error",
          message: "Logo URL must use HTTP or HTTPS protocol",
        });
      }
    } catch (error) {
      return res.status(400).json({
        status: "error",
        message: "Invalid logo URL format",
      });
    }
  }

  next();
};

// Default logo URL (dummy logo)
const DEFAULT_LOGO_URL =
  "https://via.placeholder.com/100x100/000000/FFFFFF?text=LOGO";

// Helper function untuk download logo
async function downloadLogo(logoUrl) {
  try {
    const response = await axios.get(logoUrl, {
      responseType: "arraybuffer",
      timeout: 10000, // 10 second timeout
      maxContentLength: 5 * 1024 * 1024, // 5MB max file size
      maxRedirects: 3,
      headers: {
        "User-Agent": "QR-Generator/1.0",
      },
    });

    // Validate content type
    const contentType = response.headers["content-type"];
    if (!contentType || !contentType.startsWith("image/")) {
      console.log("Invalid content type for logo:", contentType);
      return null;
    }

    // Validate file size
    const buffer = Buffer.from(response.data);
    if (buffer.length > 5 * 1024 * 1024) {
      // 5MB limit
      console.log("Logo file too large:", buffer.length);
      return null;
    }

    // Validate that it's actually an image by trying to read it
    try {
      const testImage = await Jimp.read(buffer);
      // Check reasonable dimensions
      if (testImage.bitmap.width > 2000 || testImage.bitmap.height > 2000) {
        console.log(
          "Logo dimensions too large:",
          testImage.bitmap.width,
          "x",
          testImage.bitmap.height
        );
        return null;
      }
      if (testImage.bitmap.width < 10 || testImage.bitmap.height < 10) {
        console.log(
          "Logo dimensions too small:",
          testImage.bitmap.width,
          "x",
          testImage.bitmap.height
        );
        return null;
      }
    } catch (imageError) {
      console.log("Invalid image format:", imageError.message);
      return null;
    }

    return buffer;
  } catch (error) {
    console.log("Failed to download logo:", error.message);
    // Return null to use default logo
    return null;
  }
}

// Helper function untuk create default logo
async function createDefaultLogo() {
  try {
    // Create a high-quality square logo for optimal QR integration
    const logoSize = 100;
    const logo = new Jimp({
      width: logoSize,
      height: logoSize,
      color: "#1e40af",
    });

    // Load font for text
    const font = await Jimp.loadFont(Jimp.FONT_SANS_16_WHITE);

    // Create gradient effect (simple top-to-bottom)
    logo.scan(0, 0, logoSize, logoSize, function (x, y, idx) {
      const gradientFactor = y / logoSize;
      const baseColor = 0x1e40af; // Blue
      const r = (baseColor >> 16) & 0xff;
      const g = (baseColor >> 8) & 0xff;
      const b = baseColor & 0xff;

      // Darken towards bottom
      const newR = Math.floor(r * (1 - gradientFactor * 0.3));
      const newG = Math.floor(g * (1 - gradientFactor * 0.3));
      const newB = Math.floor(b * (1 - gradientFactor * 0.3));

      this.bitmap.data[idx] = newR;
      this.bitmap.data[idx + 1] = newG;
      this.bitmap.data[idx + 2] = newB;
    });

    // Add rounded corners with smooth edges
    const radius = 12;
    logo.scan(0, 0, logoSize, logoSize, function (x, y, idx) {
      const corners = [
        { cx: radius, cy: radius }, // top-left
        { cx: logoSize - radius, cy: radius }, // top-right
        { cx: radius, cy: logoSize - radius }, // bottom-left
        { cx: logoSize - radius, cy: logoSize - radius }, // bottom-right
      ];

      for (const corner of corners) {
        const dx = x - corner.cx;
        const dy = y - corner.cy;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // Check if point is in corner area and outside radius
        const inCornerArea =
          (x < radius || x > logoSize - radius) &&
          (y < radius || y > logoSize - radius);

        if (inCornerArea && distance > radius) {
          this.bitmap.data[idx + 3] = 0; // Make transparent
        }
      }
    });

    // Add "QR" text in center
    const textWidth = Jimp.measureText(font, "QR");
    const textHeight = Jimp.measureTextHeight(font, "QR", textWidth);
    const textX = Math.round((logoSize - textWidth) / 2);
    const textY = Math.round((logoSize - textHeight) / 2);

    logo.print(font, textX, textY, "QR");

    // Add subtle border for better definition
    logo.scan(0, 0, logoSize, logoSize, function (x, y, idx) {
      const isEdge =
        x === 0 || x === logoSize - 1 || y === 0 || y === logoSize - 1;
      const alpha = this.bitmap.data[idx + 3];

      if (isEdge && alpha > 0) {
        // Darken edge pixels
        this.bitmap.data[idx] = Math.floor(this.bitmap.data[idx] * 0.7);
        this.bitmap.data[idx + 1] = Math.floor(this.bitmap.data[idx + 1] * 0.7);
        this.bitmap.data[idx + 2] = Math.floor(this.bitmap.data[idx + 2] * 0.7);
      }
    });

    return await logo.getBuffer("image/png");
  } catch (error) {
    console.error("Error creating default logo:", error);
    return null;
  }
}

// Helper function untuk generate QR dengan logo
async function generateQRWithLogo(data, logoBuffer, width = 300, height = 300) {
  try {
    // Generate QR code with HIGH error correction for better logo compatibility
    const qrBuffer = await QRCode.toBuffer(data, {
      width: width,
      height: height,
      margin: 2,
      errorCorrectionLevel: "H", // High error correction (30% recovery)
      type: "png",
      quality: 0.92,
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    });

    // Load QR code image
    const qrImage = await Jimp.read(qrBuffer);

    if (logoBuffer) {
      // Load logo
      const logo = await Jimp.read(logoBuffer);

      // Calculate optimal logo size (15% of QR code for better scanability)
      const qrSize = Math.min(width, height);
      const maxLogoSize = Math.floor(qrSize * 0.15);

      // Get original logo dimensions
      const originalWidth = logo.bitmap.width;
      const originalHeight = logo.bitmap.height;

      // Calculate aspect ratio
      const aspectRatio = originalWidth / originalHeight;

      let newWidth, newHeight;

      // Calculate new dimensions while maintaining aspect ratio
      if (aspectRatio > 1) {
        // Landscape: width > height
        newWidth = maxLogoSize;
        newHeight = Math.round(maxLogoSize / aspectRatio);
      } else if (aspectRatio < 1) {
        // Portrait: height > width
        newHeight = maxLogoSize;
        newWidth = Math.round(maxLogoSize * aspectRatio);
      } else {
        // Square: width = height
        newWidth = maxLogoSize;
        newHeight = maxLogoSize;
      }

      // Ensure minimum size constraints for visibility
      const minSize = 24;
      newWidth = Math.max(newWidth, minSize);
      newHeight = Math.max(newHeight, minSize);

      // Ensure maximum size constraints for scanability
      const absoluteMaxSize = Math.floor(qrSize * 0.2);
      if (newWidth > absoluteMaxSize) {
        newHeight = Math.round((newHeight * absoluteMaxSize) / newWidth);
        newWidth = absoluteMaxSize;
      }
      if (newHeight > absoluteMaxSize) {
        newWidth = Math.round((newWidth * absoluteMaxSize) / newHeight);
        newHeight = absoluteMaxSize;
      }

      // Resize logo with calculated dimensions using high quality
      logo.resize({
        w: Math.round(newWidth),
        h: Math.round(newHeight),
        mode: Jimp.RESIZE_LANCZOS3, // High quality resize
      });

      // Create white background circle/square for logo contrast
      const backgroundSize = Math.max(newWidth, newHeight) + 8; // 4px padding on each side
      const background = new Jimp({
        width: backgroundSize,
        height: backgroundSize,
        color: "#FFFFFF",
      });

      // Create rounded background for better aesthetics
      background.scan(
        0,
        0,
        backgroundSize,
        backgroundSize,
        function (x, y, idx) {
          const centerX = backgroundSize / 2;
          const centerY = backgroundSize / 2;
          const radius = backgroundSize / 2;
          const distance = Math.sqrt(
            Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2)
          );

          if (distance > radius) {
            this.bitmap.data[idx + 3] = 0; // Make transparent (rounded corners)
          }
        }
      );

      // Center logo on background
      const logoX = Math.round((backgroundSize - newWidth) / 2);
      const logoY = Math.round((backgroundSize - newHeight) / 2);
      background.composite(logo, logoX, logoY);

      // Calculate center position for the background on QR code
      const bgX = Math.round((qrImage.bitmap.width - backgroundSize) / 2);
      const bgY = Math.round((qrImage.bitmap.height - backgroundSize) / 2);

      // Composite background with logo onto QR code
      qrImage.composite(background, bgX, bgY);
    }

    return await qrImage.getBuffer("image/png");
  } catch (error) {
    throw new Error(`Failed to generate QR code: ${error.message}`);
  }
}

// Helper function untuk extract activation code dari LPA string
function extractActivationCode(lpaString) {
  // Format: "LPA:1$SMDP$ACTIVATION_CODE"
  const parts = lpaString.split("$");
  if (parts.length >= 3) {
    return parts[2]; // ACTIVATION_CODE part
  }
  return null;
}

// Main endpoint untuk generate QR code
app.get("/generate-qr", validateQRParams, async (req, res) => {
  try {
    const { data, logo, width = 300, height = 300 } = req.query;

    // Parse dimensions
    const qrWidth = parseInt(width) || 300;
    const qrHeight = parseInt(height) || 300;

    let fileName;
    let filePath;
    let folderPath;

    // Check if data contains LPA
    if (data.includes("LPA")) {
      const activationCode = extractActivationCode(data);

      if (activationCode) {
        fileName = `${activationCode}.png`;
        folderPath = path.join(__dirname, "storage", "activation_code");
        filePath = path.join(folderPath, fileName);

        // Check if file already exists
        if (fs.existsSync(filePath)) {
          return res.json({
            status: "success",
            message: "QR code already exists",
            file_path: filePath,
            url: `${req.protocol}://${req.get(
              "host"
            )}/storage/activation_code/${fileName}`,
          });
        }
      } else {
        // If can't extract activation code, treat as general
        fileName = `qr_${Date.now()}.png`;
        folderPath = path.join(__dirname, "storage", "general");
        filePath = path.join(folderPath, fileName);
      }
    } else {
      // General QR code
      fileName = `qr_${Date.now()}.png`;
      folderPath = path.join(__dirname, "storage", "general");
      filePath = path.join(folderPath, fileName);
    }

    // Ensure folder exists
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }

    // Download or create logo
    let logoBuffer = null;
    if (logo) {
      logoBuffer = await downloadLogo(logo);
    }

    // If no logo provided or download failed, create default
    if (!logoBuffer) {
      logoBuffer = await createDefaultLogo();
    }

    // Generate QR code with logo
    const qrBuffer = await generateQRWithLogo(
      data,
      logoBuffer,
      qrWidth,
      qrHeight
    );

    // Save file
    fs.writeFileSync(filePath, qrBuffer);

    // Determine URL path based on folder
    const urlPath =
      data.includes("LPA") && extractActivationCode(data)
        ? `activation_code/${fileName}`
        : `general/${fileName}`;

    res.json({
      status: "success",
      message: "QR code generated successfully",
      file_path: filePath,
      url: `${req.protocol}://${req.get("host")}/storage/${urlPath}`,
    });
  } catch (error) {
    console.error("Error generating QR code:", error);
    res.status(500).json({
      status: "error",
      message: error.message || "Internal server error",
    });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "success",
    message: "QR Code Generator API is running",
    timestamp: new Date().toISOString(),
  });
});

// API documentation endpoint
app.get("/", (req, res) => {
  res.json({
    name: "QR Code Generator API",
    version: "1.0.0",
    endpoints: {
      "GET /generate-qr": {
        description: "Generate QR code with optional logo",
        parameters: {
          data: "Required. QR code content",
          logo: "Optional. Logo URL",
          width: "Optional. QR code width (default: 300)",
          height: "Optional. QR code height (default: 300)",
        },
        example:
          "/generate-qr?data=LPA:1$SMDP$ABC123&logo=https://example.com/logo.png&width=400&height=400",
      },
      "GET /health": {
        description: "Health check endpoint",
      },
    },
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    status: "error",
    message: "Something went wrong!",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    message: "Endpoint not found",
  });
});

app.listen(PORT, () => {
  console.log(`QR Code Generator API is running on port ${PORT}`);
  console.log(`API Documentation: http://localhost:${PORT}/`);
  console.log(`Health Check: http://localhost:${PORT}/health`);
});

module.exports = app;
