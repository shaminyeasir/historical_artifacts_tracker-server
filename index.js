const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.gggmkxr.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        // Connect the client to the server	(optional starting in v4.7)
        await client.connect();

        const artifactsCollection = client.db('historicalArtifactsDB').collection('artifacts');
        const usersCollection = client.db('historicalArtifactsDB').collection('users');

        app.get('/allartifacts', async (req, res) => {
            const result = await artifactsCollection.find().toArray();
            res.send(result);
        });
        app.get('/allartifacts_top6', async (req, res) => {
            try {
                const result = await artifactsCollection
                    .find()
                    .sort({ likeCount: -1 })
                    .limit(6)
                    .toArray();

                res.send(result);
            } catch (error) {
                console.error('Error fetching top artifacts:', error);
                res.status(500).send({ message: 'Internal Server Error' });
            }
        });

        app.post('/addartifacts', async (req, res) => {
            const newArtifact = req.body;
            console.log(newArtifact);
            const result = await artifactsCollection.insertOne(newArtifact);
            res.send(result);
        })


        app.get('/artifacts/:id', async (req, res) => {
            const id = req.params.id;
            const artifact = await artifactsCollection.findOne({ _id: new ObjectId(id) });
            res.send(artifact);
        });


        app.patch('/artifacts/:id/like', async (req, res) => {
            const id = req.params.id;
            const { likeCount } = req.body;

            const result = await artifactsCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: { likeCount: likeCount } }
            );
            res.send(result);
        });

        app.put('/artifacts/:id', async (req, res) => {
            try {
                const id = req.params.id;
                const updatedArtifact = req.body;

                const result = await artifactsCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: updatedArtifact }
                );

                res.send(result);
            } catch (err) {
                res.status(500).send({ message: 'Error updating artifact', error: err.message });
            }
        });



        // Send a ping to confirm a successful connection
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        //await client.close();
    }
}
run().catch(console.dir);

//GET api and listen port

app.get('/', (req, res) => {
    res.send('Historical Artifacts Tracker  server is live.');
});

app.listen(port, () => {
    console.log(`Historical Artifacts Tracker server is running on port ${port}`);
});
