import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';

const formatTime = (ms) => (ms ? new Date(ms).toLocaleString() : 'earlier');

/**
 * Offered once at startup when the last session ended without its changes being saved or
 * discarded (a crash, a power cut, a forced quit): the autosaved draft can be restored.
 */
const RecoveryPrompt = () => {
    const [draft, setDraft] = useState(null);

    useEffect(() => {
        const documents = window.api?.document;
        if (!documents) return;
        documents
            .getDraft()
            .then(setDraft)
            .catch(() => setDraft(null));
    }, []);

    const finish = (action) => {
        setDraft(null);
        window.api.document[action]();
    };

    return (
        <Dialog open={draft !== null} aria-labelledby="recovery-title">
            <DialogTitle id="recovery-title">Recover unsaved changes?</DialogTitle>
            <DialogContent>
                <DialogContentText>
                    Diagrammable closed unexpectedly with unsaved changes to{' '}
                    <strong>{draft?.names.join(', ')}</strong> (autosaved{' '}
                    {formatTime(draft?.savedAt)}).
                </DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => finish('discardDraft')}>Discard</Button>
                <Button onClick={() => finish('restoreDraft')} variant="contained" autoFocus>
                    Restore
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default RecoveryPrompt;
