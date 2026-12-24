import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import diagrams from '../../context/diagrams';

const MERMAID_DOCS_URL = 'https://mermaid.js.org/intro/';

// The guide ships inside the app: the app itself never loads a page from the network. The
// link to the full Mermaid documentation opens in the user's own browser.
const Guide = () => {
    const openDocs = () => window.api.openExternal(MERMAID_DOCS_URL);

    return (
        <div id="guideContainer">
            <Card>
                <CardContent>
                    <Typography variant="h5" component="h1" gutterBottom>
                        User Guide
                    </Typography>
                    <Typography paragraph>
                        Diagrams are written as text in the Mermaid language. Pick a starting point
                        on the Chart Selector page, then edit the text; the preview updates as you
                        type. Scroll to zoom and drag to pan.
                    </Typography>
                    <Button variant="outlined" color="secondary" onClick={openDocs}>
                        Open the Mermaid documentation in your browser
                    </Button>
                    <Typography variant="h6" component="h2" sx={{ mt: 3 }} gutterBottom>
                        Examples
                    </Typography>
                    {diagrams.map((diagram) => (
                        <div key={diagram.id}>
                            <Typography variant="subtitle1" component="h3">
                                {diagram.name}
                            </Typography>
                            <pre>{diagram.code.join('\n')}</pre>
                        </div>
                    ))}
                </CardContent>
            </Card>
        </div>
    );
};

export default Guide;
