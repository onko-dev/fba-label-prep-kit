// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.10.377/pdf.worker.min.js`;

document.addEventListener('DOMContentLoaded', () => {
    const appContainer = document.getElementById('app');
    
    if (!appContainer) {
        console.error("App container not found!");
        return;
    }

    console.log("FBA Label Prep Kit Initialized.");
    
    // Initial UI render
    renderInitialUI();
});

function renderInitialUI() {
    const appContainer = document.getElementById('app');
    appContainer.innerHTML = `
        <div class="tab-container">
            <button class="tab-button active" data-tab="convert">Convert 30-up PDF</button>
            <button class="tab-button" data-tab="generate-fnsku">Generate FNSKU</button>
            <button class="tab-button" data-tab="generate-suffocation">Suffocation Warning</button>
            <button class="tab-button" data-tab="generate-set">Set/Bundle Label</button>
        </div>
        <div id="tab-content" class="tab-content">
            <!-- Content will be dynamically loaded here -->
        </div>
    `;
    
    // Add event listeners for tabs
    const tabButtons = document.querySelectorAll('.tab-button');
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            // Deactivate all buttons
            tabButtons.forEach(btn => btn.classList.remove('active'));
            // Activate clicked button
            button.classList.add('active');
            // Load content for the selected tab
            loadTabContent(button.dataset.tab);
        });
    });

    // Load initial tab content
    loadTabContent('convert');
}

function loadTabContent(tabName) {
    const tabContentContainer = document.getElementById('tab-content');
    console.log(`Loading content for: ${tabName}`);
    
    // Placeholder for tab content
    switch(tabName) {
        case 'convert':
            tabContentContainer.innerHTML = `
                <h2>Convert 30-up FNSKU PDF</h2>
                <p>Select the 30-up PDF file from Amazon to begin the conversion process.</p>
                <input type="file" id="pdf-upload" accept="application/pdf">
                <div id="pdf-preview"></div>
            `;
            document.getElementById('pdf-upload').addEventListener('change', handlePdfUpload);
            break;
        case 'generate-fnsku':
            tabContentContainer.innerHTML = `
                <h2>Generate FNSKU Label</h2>
                <p>Enter the required information to generate a single FNSKU label.</p>
                <form id="fnsku-form">
                    <label for="fnsku-code">FNSKU Code:</label><br>
                    <input type="text" id="fnsku-code" name="fnsku-code" required placeholder="X00EXAMPLE"><br><br>
                    
                    <label for="product-name">Product Name:</label><br>
                    <input type="text" id="product-name" name="product-name" required placeholder="My Awesome Product - Blue"><br><br>
                    
                    <label for="product-condition">Product Condition:</label><br>
                    <input type="text" id="product-condition" name="product-condition" placeholder="New"><br><br>

                    <button type="submit">Generate Label</button>
                </form>
                <div id="fnsku-output"></div>
            `;
            document.getElementById('fnsku-form').addEventListener('submit', handleFnskuFormSubmit);
            break;
        case 'generate-suffocation':
            tabContentContainer.innerHTML = `
                <h2>Generate Suffocation Warning Label</h2>
                <p>Select your poly bag's total length plus width when laid flat. The tool will automatically generate a compliant label with the correct font size.</p>
                <form id="suffocation-form">
                    <label for="bag-size">Total Length + Width of Bag:</label><br>
                    <select id="bag-size" name="bag-size">
                        <option value="10">Under 25 inches (10pt font)</option>
                        <option value="14">25 to 30 inches (14pt font)</option>
                        <option value="18">30 to 40 inches (18pt font)</option>
                        <option value="24">Over 40 inches (24pt font)</option>
                    </select>
                    <br><br>
                    <button type="submit">Generate Label</button>
                </form>
                <div id="suffocation-output"></div>
            `;
            document.getElementById('suffocation-form').addEventListener('submit', handleSuffocationFormSubmit);
            break;
        case 'generate-set':
            tabContentContainer.innerHTML = `
                <h2>Generate "Sold as Set" Label</h2>
                <p>Click the button to generate a standard "Sold as a set - Do not separate" label.</p>
                <form id="set-form">
                    <button type="submit">Generate Label</button>
                </form>
                <div id="set-output"></div>
            `;
            document.getElementById('set-form').addEventListener('submit', handleSetFormSubmit);
            break;
        default:
            tabContentContainer.innerHTML = '<p>Select a tab.</p>';
    }
}

function handlePdfUpload(event) {
    const file = event.target.files[0];
    if (!file || file.type !== 'application/pdf') {
        console.error('No PDF file selected.');
        alert('Please select a valid PDF file.');
        return;
    }

    console.log(`File selected: ${file.name}`);
    
    const fileReader = new FileReader();
    fileReader.onload = function() {
        const typedarray = new Uint8Array(this.result);
        processPdf(typedarray);
    };
    fileReader.readAsArrayBuffer(file);
}

async function processPdf(pdfData) {
    console.log('Processing PDF data with pdf.js...');
    const previewContainer = document.getElementById('pdf-preview');
    previewContainer.innerHTML = '<p>Loading PDF and extracting labels...</p>';

    try {
        const pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
        const numPages = pdf.numPages;
        console.log(`PDF has ${numPages} page(s).`);

        previewContainer.innerHTML = ''; // Clear loading text

        for (let i = 1; i <= numPages; i++) {
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 2.0 }); // Use higher scale for better quality
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            const renderContext = {
                canvasContext: context,
                viewport: viewport
            };
            await page.render(renderContext).promise;
            console.log(`Page ${i} rendered.`);
            
            // Now, extract labels from this canvas
            extractLabelsFromCanvas(canvas, i);
        }

    } catch (error) {
        console.error('Error processing PDF:', error);
        previewContainer.innerHTML = `<p style="color: red;">Error: Could not load PDF file. It may be corrupt or in an unsupported format.</p>`;
    }
}

function extractLabelsFromCanvas(sourceCanvas, pageNum) {
    console.log(`Extracting labels from page ${pageNum}...`);
    const previewContainer = document.getElementById('pdf-preview');
    
    // Standard 30-up label layout constants (Avery 5160 on US Letter)
    // All dimensions are ratios of the total canvas size.
    const a4_US_LETTER_RATIO = 8.5 / 11.0;
    const isUsLetter = Math.abs((sourceCanvas.width / sourceCanvas.height) - a4_US_LETTER_RATIO) < 0.05;

    let TOP_MARGIN, LEFT_MARGIN, LABEL_WIDTH, LABEL_HEIGHT, HORIZONTAL_GUTTER, VERTICAL_GUTTER;

    // Dimensions for US Letter paper (30 labels)
    if (isUsLetter) {
        console.log("Detected US Letter format.");
        TOP_MARGIN = 0.5 / 11.0;
        LEFT_MARGIN = 0.1875 / 8.5;
        LABEL_WIDTH = 2.625 / 8.5;
        LABEL_HEIGHT = 1.0 / 11.0;
        HORIZONTAL_GUTTER = 0.125 / 8.5;
        VERTICAL_GUTTER = 0; // No vertical gutter
    } else {
        // Fallback for A4 or other formats - can be refined
        console.warn("Detected non-US Letter format. Using fallback dimensions.");
        TOP_MARGIN = 0.045;
        LEFT_MARGIN = 0.022;
        LABEL_WIDTH = 0.308;
        LABEL_HEIGHT = 0.0909;
        HORIZONTAL_GUTTER = 0.0147;
        VERTICAL_GUTTER = 0;
    }


    const pageHeader = document.createElement('h3');
    pageHeader.textContent = `Page ${pageNum} - Extracted Labels`;
    previewContainer.appendChild(pageHeader);
    
    const labelsGrid = document.createElement('div');
    labelsGrid.style.display = 'grid';
    labelsGrid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(200px, 1fr))';
    labelsGrid.style.gap = '10px';
    previewContainer.appendChild(labelsGrid);

    for (let row = 0; row < 10; row++) {
        for (let col = 0; col < 3; col++) {
            const labelCanvas = document.createElement('canvas');
            const labelCtx = labelCanvas.getContext('2d');

            const sourceX = (LEFT_MARGIN + col * (LABEL_WIDTH + HORIZONTAL_GUTTER)) * sourceCanvas.width;
            const sourceY = (TOP_MARGIN + row * (LABEL_HEIGHT + VERTICAL_GUTTER)) * sourceCanvas.height;
            const sourceWidth = LABEL_WIDTH * sourceCanvas.width;
            const sourceHeight = LABEL_HEIGHT * sourceCanvas.height;

            labelCanvas.width = sourceWidth;
            labelCanvas.height = sourceHeight;
            labelCanvas.style.border = '1px solid #ccc';
            labelCanvas.style.width = '200px'; // For display purposes
            labelCanvas.style.height = 'auto';


            labelCtx.drawImage(
                sourceCanvas,
                sourceX,
                sourceY,
                sourceWidth,
                sourceHeight,
                0,
                0,
                sourceWidth,
                sourceHeight
            );
            
            labelsGrid.appendChild(labelCanvas);
        }
    }
    console.log(`Finished extracting labels from page ${pageNum}.`);
}

function handleFnskuFormSubmit(event) {
    event.preventDefault();
    console.log("FNSKU form submitted.");

    const form = event.target;
    const fnsku = form.elements['fnsku-code'].value;
    const productName = form.elements['product-name'].value;
    const condition = form.elements['product-condition'].value;

    const outputContainer = document.getElementById('fnsku-output');
    outputContainer.innerHTML = ''; // Clear previous output

    // Create a container for the label
    const labelContainer = document.createElement('div');
    labelContainer.style.width = '400px'; // Approx 2x1 inch ratio for display
    labelContainer.style.height = '200px';
    labelContainer.style.padding = '10px';
    labelContainer.style.border = '1px solid black';
    labelContainer.style.backgroundColor = 'white';
    labelContainer.style.fontFamily = 'Arial, sans-serif';
    labelContainer.style.textAlign = 'center';

    // Barcode element
    const barcodeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    barcodeSvg.id = 'barcode';
    
    // Text elements
    const productNameDiv = document.createElement('div');
    productNameDiv.textContent = productName;
    productNameDiv.style.fontSize = '14px';
    productNameDiv.style.whiteSpace = 'nowrap';
    productNameDiv.style.overflow = 'hidden';
    productNameDiv.style.textOverflow = 'ellipsis';


    const conditionDiv = document.createElement('div');
    conditionDiv.textContent = condition;
    conditionDiv.style.fontSize = '14px';

    // Assemble the label
    labelContainer.id = 'fnsku-label-to-print';
    labelContainer.appendChild(barcodeSvg);
    labelContainer.appendChild(productNameDiv);
    labelContainer.appendChild(conditionDiv);
    outputContainer.appendChild(labelContainer);

    // Add a print button
    const printButton = document.createElement('button');
    printButton.textContent = 'Download Label as PDF';
    printButton.style.marginTop = '10px';
    printButton.onclick = () => printElementAsPdf('fnsku-label-to-print', 'fnsku-label');
    outputContainer.appendChild(printButton);

    // Generate barcode
    try {
        JsBarcode("#barcode", fnsku, {
            format: "CODE128",
            width: 2,
            height: 80,
            displayValue: true,
            fontOptions: "bold",
            fontSize: 18,
            margin: 10
        });
        console.log("Barcode generated successfully.");
    } catch (e) {
        console.error("Error generating barcode:", e);
        outputContainer.innerHTML = `<p style="color: red;">Error: Could not generate barcode. Please check the FNSKU code.</p>`;
    }
}

function handleSuffocationFormSubmit(event) {
    event.preventDefault();
    console.log("Suffocation warning form submitted.");

    const form = event.target;
    const selectedSize = form.elements['bag-size'].value;

    const outputContainer = document.getElementById('suffocation-output');
    outputContainer.innerHTML = ''; // Clear previous output

    const warningText = "WARNING: To avoid danger of suffocation, keep this plastic bag away from babies and children. Do not use this bag in cribs, beds, carriages or playpens. This bag is not a toy.";

    const labelContainer = document.createElement('div');
    labelContainer.style.padding = '20px';
    labelContainer.style.border = '2px solid black';
    labelContainer.style.backgroundColor = 'white';
    labelContainer.style.textAlign = 'center';
    labelContainer.style.maxWidth = '500px';

    const textElement = document.createElement('p');
    textElement.innerText = warningText;
    textElement.style.margin = '0';
    textElement.style.fontWeight = 'bold';
    textElement.style.fontFamily = 'Arial, sans-serif';
    textElement.style.fontSize = `${selectedSize}pt`;

    labelContainer.id = 'suffocation-label-to-print';
    labelContainer.appendChild(textElement);
    outputContainer.appendChild(labelContainer);

    // Add a print button
    const printButton = document.createElement('button');
    printButton.textContent = 'Download Label as PDF';
    printButton.style.marginTop = '10px';
    printButton.onclick = () => printElementAsPdf('suffocation-label-to-print', 'suffocation-warning');
    outputContainer.appendChild(printButton);
    
    console.log(`Generated suffocation warning label with ${selectedSize}pt font.`);
}

function handleSetFormSubmit(event) {
    event.preventDefault();
    console.log("Set/bundle form submitted.");

    const outputContainer = document.getElementById('set-output');
    outputContainer.innerHTML = ''; // Clear previous output

    const labelContainer = document.createElement('div');
    labelContainer.style.padding = '20px';
    labelContainer.style.border = '2px solid black';
    labelContainer.style.backgroundColor = 'white';
    labelContainer.style.textAlign = 'center';
    labelContainer.style.maxWidth = '400px';
    labelContainer.style.fontFamily = 'Arial, sans-serif';
    
    const line1 = document.createElement('p');
    line1.textContent = "Sold as set";
    line1.style.fontWeight = 'bold';
    line1.style.fontSize = '18pt';
    line1.style.margin = '0 0 10px 0';
    
    const line2 = document.createElement('p');
    line2.textContent = "This is a set. Do not separate.";
    line2.style.fontWeight = 'bold';
    line2.style.fontSize = '14pt';
    line2.style.margin = '0';

    labelContainer.id = 'set-label-to-print';
    labelContainer.appendChild(line1);
    labelContainer.appendChild(line2);
    outputContainer.appendChild(labelContainer);
    
    // Add a print button
    const printButton = document.createElement('button');
    printButton.textContent = 'Download Label as PDF';
    printButton.style.marginTop = '10px';
    printButton.onclick = () => printElementAsPdf('set-label-to-print', 'set-label');
    outputContainer.appendChild(printButton);
    
    console.log("Generated 'Sold as set' label.");
}

function printElementAsPdf(elementId, filename) {
    console.log(`Generating PDF for element: ${elementId}`);
    const { jsPDF } = window.jspdf;
    const input = document.getElementById(elementId);

    if (!input) {
        console.error(`Element with id ${elementId} not found.`);
        return;
    }

    html2canvas(input, { scale: 3 }) // Use a higher scale for better resolution
        .then((canvas) => {
            const imgData = canvas.toDataURL('image/png');
            
            // Define label size in inches (e.g., 2x1 for thermal)
            const labelWidthInches = 2.5;
            const labelHeightInches = 1.25;

            // Create a new PDF document with custom dimensions
            const pdf = new jsPDF({
                orientation: 'landscape',
                unit: 'in',
                format: [labelWidthInches, labelHeightInches]
            });

            // Add the image to the PDF, fitting it to the page
            pdf.addImage(imgData, 'PNG', 0, 0, labelWidthInches, labelHeightInches);
            pdf.save(`${filename}.pdf`);
            console.log('PDF saved.');
        })
        .catch(err => {
            console.error('Error generating PDF:', err);
        });
}

